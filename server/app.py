"""WSGI 应用。同源托管前端；脱机文件及教学平台可通过显式配置跨域连接。"""
from io import BytesIO
from pathlib import Path
from threading import BoundedSemaphore
from wsgiref.simple_server import make_server, WSGIServer
from socketserver import ThreadingMixIn
import json
import mimetypes
import os
import traceback
from PIL import Image, UnidentifiedImageError
from inference import MODELS, FILES, faces, foreground, subjects

PUBLIC = Path(__file__).resolve().parents[1] / 'frontend'
ORIGINS = set(filter(None,os.getenv('PICCRAFT_ORIGINS','').split(',')))
LIMIT = 9*1024*1024
SLOT = BoundedSemaphore(1)
TYPES = {'.js':'application/javascript','.svg':'image/svg+xml','.css':'text/css','.html':'text/html'}
ROUTES = {'/api/faces','/api/foreground','/api/subjects'}


def parse_boxes(raw):
    items = json.loads(raw)
    if not isinstance(items,list) or not 1<=len(items)<=8:
        raise ValueError
    for box in items:
        if not isinstance(box,list) or len(box)!=4 or any(type(n) not in (int,float) for n in box):
            raise ValueError
        x,y,w,h = box
        if not (0<=x<x+w<=1.00001 and 0<=y<y+h<=1.00001):
            raise ValueError
    return items


def application(env,start_response):
    path = env.get('PATH_INFO','')
    method = env['REQUEST_METHOD']
    origin = env.get('HTTP_ORIGIN')
    headers = [('X-Content-Type-Options','nosniff'),('Cache-Control','no-store'),('Vary','Origin')]

    def reply(status,body,kind='application/json'):
        if not isinstance(body,bytes):
            body = json.dumps(body,ensure_ascii=False).encode()
        start_response(status,headers+[('Content-Type',kind),('Content-Length',str(len(body)))])
        return [body]

    if not path.startswith('/api/'):
        file = (PUBLIC / (path[1:] or 'index.html')).resolve()
        if method!='GET' or not file.is_relative_to(PUBLIC) or not file.is_file():
            return reply('404 Not Found',{})
        return reply('200 OK',file.read_bytes(),TYPES.get(file.suffix) or mimetypes.guess_type(file.name)[0] or 'text/plain')

    if origin and origin not in ORIGINS and origin not in ('https://'+env.get('HTTP_HOST',''),'http://'+env.get('HTTP_HOST','')):
        return reply('403 Forbidden',{'error':'当前站点未获准使用此服务'})
    if origin:
        headers.extend([('Access-Control-Allow-Origin',origin),('Access-Control-Allow-Methods','GET, POST, OPTIONS'),
                        ('Access-Control-Allow-Headers','Content-Type, X-Boxes')])
    if method=='OPTIONS':
        return reply('200 OK',{})
    if path=='/api/health' and method=='GET':
        ready = all((MODELS/name).is_file() for name in FILES)
        return reply('200 OK' if ready else '503 Service Unavailable',{'piccraft':1,'ready':ready})
    if path not in ROUTES or method!='POST':
        return reply('404 Not Found',{})
    if env.get('CONTENT_TYPE')!='image/png':
        return reply('415 Unsupported Media Type',{'error':'仅接受 PNG 预览图'})
    try:
        length = int(env.get('CONTENT_LENGTH') or 0)
    except ValueError:
        length = 0
    if not 0<length<=LIMIT:
        return reply('413 Payload Too Large',{'error':'预览图大小超限'})
    if not SLOT.acquire(False):
        return reply('503 Service Unavailable',{'error':'服务忙，请稍后重试'})
    try:
        boxes = parse_boxes(env.get('HTTP_X_BOXES','[]')) if path=='/api/subjects' else []
        data = env['wsgi.input'].read(length)
        if not data.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError
        with Image.open(BytesIO(data),formats=['PNG']) as src:
            if max(src.size)>1600 or min(src.size)<8:
                raise ValueError
            photo = src.convert('RGB')
        if path=='/api/faces':
            return reply('200 OK',{'faces':faces(photo)})
        mask = foreground(photo) if path=='/api/foreground' else subjects(photo,boxes)
        if not mask.any():
            return reply('422 Unprocessable Entity',{'error':'未找到主体，请重新框选或用涂抹修正'})
        buf = BytesIO()
        Image.fromarray(mask).save(buf,'PNG')
        return reply('200 OK',buf.getvalue(),'image/png')
    except (ValueError,OSError,Image.DecompressionBombError,UnidentifiedImageError,RecursionError):
        return reply('400 Bad Request',{'error':'图片或选区无效'})
    except Exception:
        traceback.print_exc()
        return reply('500 Internal Server Error',{'error':'模型运行失败，请检查服务日志'})
    finally:
        SLOT.release()


class LocalServer(ThreadingMixIn, WSGIServer):
    daemon_threads = True


if __name__=='__main__':
    port = int(os.getenv('PORT','8765'))
    print(f'PICCRAFT  http://127.0.0.1:{port}',flush=True)
    with make_server('127.0.0.1',port,application,server_class=LocalServer) as server:
        server.serve_forever()
