"""PICCRAFT 桌面模型的无 Qt 适配。输入为 RGB，输出为归一化人脸框或灰度蒙版。"""
from functools import lru_cache
from pathlib import Path
import os
import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image

MODELS = Path(__file__).resolve().parent / 'models'
FILES = ['face_detection_yunet_2023mar.onnx','u2netp.onnx',
         'mobile_sam_image_encoder.onnx','sam_mask_decoder_single.onnx']
cv2.setNumThreads(1)


@lru_cache(maxsize=3)
def session(index):
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = min(4, os.cpu_count() or 1)
    return ort.InferenceSession(str(MODELS / FILES[index]), opts, providers=['CPUExecutionProvider'])


def faces(photo):
    photo.thumbnail((1280,1280), Image.Resampling.BILINEAR)
    w,h = photo.size
    detector = cv2.FaceDetectorYN.create('onnx', np.frombuffer((MODELS / FILES[0]).read_bytes(), np.uint8),
                                          np.empty(0,np.uint8), (w,h), .75, .3, 5000)
    _, found = detector.detect(cv2.cvtColor(np.asarray(photo), cv2.COLOR_RGB2BGR))
    result = []
    for face in (() if found is None else found):
        x,y,a,b = map(float,face[:4])
        l,t = max(0,x/w),max(0,y/h)
        r,d = min(1,(x+a)/w),min(1,(y+b)/h)
        if r>l and d>t:
            result.append(dict(x=l,y=t,w=r-l,h=d-t))
    return result


def foreground(photo):
    w,h = photo.size
    s = 320/max(w,h)
    a,b = max(1,round(w*s)),max(1,round(h*s))
    x,y = (320-a)//2,(320-b)//2
    square = Image.new('RGB',(320,320))
    square.paste(photo.resize((a,b), Image.Resampling.BILINEAR),(x,y))
    arr = np.asarray(square,dtype=np.float32)/255
    arr = (arr-np.float32([.485,.456,.406]))/np.float32([.229,.224,.225])
    net = session(1)
    mask = net.run(None,{net.get_inputs()[0].name: arr.transpose(2,0,1)[None]})[0][0,0]
    lo,hi = mask.min(),mask.max()
    if hi-lo > 1e-6:
        mask = (mask-lo)/(hi-lo)
    gray = Image.fromarray((mask[y:y+b,x:x+a]*255).astype(np.uint8))
    return np.uint8(np.asarray(gray.resize((w,h),Image.Resampling.BILINEAR))>127)*255


def subjects(photo,boxes):
    photo.thumbnail((1024,1024), Image.Resampling.BILINEAR)
    w,h = photo.size
    s = 1024/max(w,h)
    a,b = max(1,int(w*s+.5)),max(1,int(h*s+.5))
    image = cv2.resize(np.asarray(photo),(a,b)).astype(np.float32)
    embedding = session(2).run(None,{'input_image': image})[0]
    mask = np.zeros((h,w),np.uint8)
    for x,y,r,d in boxes:
        coords = np.float32([[[x*a,y*b],[(x+r)*a,(y+d)*b]]])
        pred = session(3).run(None,dict(image_embeddings=embedding,point_coords=coords,
                point_labels=np.float32([[2,3]]),mask_input=np.zeros((1,1,256,256),np.float32),
                has_mask_input=np.zeros(1,np.float32),orig_im_size=np.float32([h,w])))[0]
        mask[pred[0,0]>0] = 255
    return mask
