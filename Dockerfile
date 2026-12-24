FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OMP_NUM_THREADS=2
WORKDIR /app
COPY server/requirements.txt /app/
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir -r requirements.txt gunicorn==23.0.0
COPY server /app/server
COPY frontend /app/frontend
COPY THIRD_PARTY_NOTICES.md /app/
USER 10001
EXPOSE 8765
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8765/api/health',timeout=4)"
CMD ["gunicorn","--chdir","/app/server","--bind","0.0.0.0:8765","--workers","1","--threads","4","--timeout","90","app:application"]
