import sys
import base64
import json
import io
from pathlib import Path
import unittest
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'server'))
from app import application


def request(path,body=b'',boxes=None,origin=None):
    env=dict(PATH_INFO=path,REQUEST_METHOD='POST' if body else 'GET',CONTENT_TYPE='image/png',
             CONTENT_LENGTH=str(len(body)),HTTP_X_BOXES=json.dumps(boxes),HTTP_ORIGIN=origin)
    env['wsgi.input']=io.BytesIO(body)
    result=[]
    data=b''.join(application(env,lambda s,h:result.append(int(s.split()[0]))))
    return result[0],data


class TestAI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        src=(ROOT/'frontend/sample.js').read_text().split('base64,')[1].split('"')[0]
        buf=io.BytesIO()
        Image.open(io.BytesIO(base64.b64decode(src))).save(buf,'PNG')
        cls.photo=buf.getvalue()

    def test_inputs(self):
        self.assertEqual(request('/api/health')[0],200)
        self.assertEqual(request('/api/subjects',self.photo,[[0,0,2,.5]])[0],400)
        self.assertEqual(request('/api/foreground',b'bad')[0],400)
        self.assertEqual(request('/api/health',origin='https://example.invalid')[0],403)
        self.assertEqual(request('/../server/app.py')[0],404)

    def test_faces(self):
        status,data=request('/api/faces',self.photo)
        self.assertEqual(status,200)
        print(data)
        self.assertTrue(json.loads(data)['faces'])

    def test_masks(self):
        for name in ('foreground','subjects'):
            status,data=request('/api/'+name,self.photo,[[.28,.01,.6,.98]])
            self.assertEqual(status,200)
            mask=Image.open(io.BytesIO(data))
            self.assertEqual(mask.getextrema(),(0,255))
            self.assertEqual(mask.size,(736,553))

if __name__=='__main__':
    unittest.main()
