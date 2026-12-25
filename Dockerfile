FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN python -m pip install --no-cache-dir --disable-pip-version-check --only-binary=:all: -r requirements.txt
COPY server.py .
COPY public/ public/
RUN chmod -R a+rX /app
USER 10001:10001
EXPOSE 8080
CMD ["python", "server.py"]
