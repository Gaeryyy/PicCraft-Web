# PicCraft 网页版

前端位于 `frontend/`，可直接打开 `frontend/index.html` 体验五种模式。Python 后端位于 `server/`，包含人脸识别和主体分割使用的 ONNX 模型。前后端可以通过同一服务运行，也可以分开部署。

从 GitHub 克隆后，在仓库根目录执行 `python -B package.py` 即可生成下列两份 ZIP。打包仅依赖 Python 标准库，生成的 `dist/` 目录不纳入版本控制。

## 提交和演示

- `dist/PicCraft-Frontend.zip` 是独立网站，根目录包含 index.html。解压后可双击打开。离线部分不依赖 Python 或外部资源。
- `dist/PicCraft-Full.zip` 包含前端、服务端、四份 ONNX 权重、测试、启动和部署文件。完整包无需再下载权重。两个包都不含桌面端源码或虚拟环境。
- 课程验收时先点击“使用示例图”，再选择模式。悬停可看完整封面。点击百分比恢复画布，按空格或拖分割线对比。返回主页保留照片，各模式独立编辑。
- 不开启服务也能手动添加监控框、画保留选区及涂抹。连接后端后在数码监控中点“自动识别人脸”，或启用“主体反选”，框选目标后点“提取主体”。在背景拼贴中点“自动识别主体”，再选素材和边界。
- 仅 AI 请求会发送预览 PNG 和必要的选区，服务不写入上传文件。预览长边最多 1400，导出重新读取原图。导入上限为 4000 万像素且边长不超过 16384。镂空按方向和比例扩展画布，拼接画布最多 6000 万像素且边长不超过 25000。浏览器显存和最大纹理也可能限制导出。
- 半调使用原 Paper Shaders 和桌面参数表，WebGL 2 不可用时降级。其余效果移植到 Canvas，随机排布、插值、符号、字体、色彩和压缩故障可能与桌面端不同。蒙版按预览尺寸制作。每张照片最多 16 个监控框、8 个主体提示框。

## 本机启动

项目目录中双击 start.cmd。它优先使用本目录虚拟环境，其次尝试上级已有的 Python 环境，仅运行服务，不自动安装依赖。保持终端打开并在浏览器访问 http://127.0.0.1:8765/ 。Ctrl+C 可结束服务。只双击 HTML 不会启动后端。

在一台新 Windows 电脑准备独立环境时，在解压后的项目根目录执行以下命令。首次安装依赖需要联网。开发验证使用 Python 3.14 x64。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r server/requirements.txt
.\.venv\Scripts\python.exe -B server/app.py
```

## 部署

推荐用完整包同源托管，避免平台跨域和本地文件访问限制。容器提供网页与 API。使用带 Docker Compose 的 Linux x86-64 主机，解压完整包并进入包含 compose.yaml 的目录。

```sh
docker compose up -d --build
curl -f http://127.0.0.1:8765/api/health
docker compose logs --tail 40
```

服务端口默认只绑定主机回环。把 HTTPS 反向代理指向 127.0.0.1:8765，保留外部 Host，上传上限设为 10 MiB，读取超时至少 90 秒。以下是可选的 Caddy 站点配置示意，域名需要替换。演示期间建议设置访问控制和请求频率限制。不要直接将 Python 本地开发服务公开。

```text
demo.example.com {
    request_body {
        max_size 10MB
    }
    reverse_proxy 127.0.0.1:8765
}
```

同源页面自动检测服务。若学校平台单独托管前端，把 `frontend/config.js` 的 SERVICE_ROOT 设置为服务的 HTTPS 根地址，再重新运行 package.py。服务端环境变量 PICCRAFT_ORIGINS 填教学平台实际的来源（协议、域名、可选端口，无路径），多个用逗号分隔，更新后重建容器。默认不允许任意跨域、file 来源或沙箱的 null 来源。平台如果禁止外部请求，请同时提交完整网站的 HTTPS 网址。右下角也可以临时输入服务地址，刷新后恢复默认。

## 接口

GET /api/health 返回模型文件就绪状态。POST /api/faces 返回归一化 x、y、w、h。POST /api/foreground 使用 U²-Net。POST /api/subjects 使用 MobileSAM，请求头 X-Boxes 是归一化数组，例如 [[0.1,0.1,0.7,0.8]]。两种分割均返回灰度 PNG。POST 正文是 image/png，限制 9 MiB、单边 8 到 1600 像素。单进程同一时间执行一个推理，繁忙时返回 503。

## 检查与打包

```powershell
python -B tests/test_api.py
node tests/browser.cjs .
python -B package.py
```

第二项仅用于开发验证，需要 Node、Playwright、Edge 及包含模型依赖的 Python。可用 PYTHON 环境变量指定解释器。会在本机 18765 端口临时运行服务。测试覆盖独立文件、WebGL、AI 接口、编辑与下载。重新打包将覆盖本目录 dist 下同名 ZIP，之后逐文件校验。详细授权记录见 THIRD_PARTY_NOTICES.md，公开展示前需核对团队素材授权。
