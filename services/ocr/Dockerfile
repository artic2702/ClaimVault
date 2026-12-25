FROM python:3.12-slim

# Libraries that OpenCV and PaddlePaddle need.
RUN apt-get update \
  && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 \
  && rm -rf /var/lib/apt/lists/*

RUN useradd --create-home ocr
WORKDIR /srv
ENV PYTHONUNBUFFERED=1 \
  PADDLE_PDX_CACHE_HOME=/srv/models \
  PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
RUN mkdir models && chown ocr models
USER ocr
# Puts the models in the image, so starting it needs no internet.
RUN python -c "from app.reader import Reader; Reader()"

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
  CMD ["python", "-c", "import urllib.request as r; r.urlopen('http://localhost:8000/health', timeout=4)"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
