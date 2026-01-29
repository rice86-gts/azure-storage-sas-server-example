# azure-storage-test-server

Azure Blob Storage에 업로드할 수 있는 SAS URL을 발급하는 간단한 Express 서버입니다.

## 요구 사항

- Node.js 18+ (최근 LTS 권장)
- Azure Storage 계정 및 Access Key
- 사용할 Blob 컨테이너 이름 (없으면 서버가 생성 시도)

## 설치 및 실행

1) 패키지 설치

```bash
npm install
```

2) `.env` 파일 생성

```bash
PORT=3000
AZURE_STORAGE_ACCOUNT=your_account_name
AZURE_STORAGE_ACCOUNT_KEY=your_account_key
AZURE_STORAGE_CONTAINER=your_container_name

# 선택 사항
CDN_ENDPOINT=https://your-cdn.example.com
SAS_EXP_MINUTES=10
```

3) 서버 실행

```bash
node index.js
```

## API

### POST `/uploads/images/prepare`

이미지 업로드용 SAS URL을 발급합니다. 업로드 경로는 `images/YYYY/MM/` 형태로 생성됩니다.

요청 바디:

```json
{
  "extensions": ["jpg", "png"]
}
```

예시:

```bash
curl -X POST http://localhost:3000/uploads/images/prepare \
  -H "Content-Type: application/json" \
  -d '{"extensions":["jpg","png"]}'
```

응답 예시:

```json
{
  "container": "your_container_name",
  "uploads": [
    {
      "blobName": "images/2026/01/uuid.jpg",
      "blobUrl": "https://<account>.blob.core.windows.net/<container>/images/2026/01/uuid.jpg",
      "uploadUrl": "https://<account>.blob.core.windows.net/<container>/images/2026/01/uuid.jpg?<sas>",
      "validFrom": "2026-01-29T12:00:00Z",
      "expiresAt": "2026-01-29T12:10:00Z",
      "permissions": "cw",
      "cdnUrl": "https://your-cdn.example.com/<container>/images/2026/01/uuid.jpg"
    }
  ]
}
```

## SAS로 파일 업로드하기

응답의 `uploadUrl`을 그대로 사용합니다:

```bash
curl -X PUT --upload-file ./photo.jpg "<uploadUrl>" \
  -H "x-ms-blob-type: BlockBlob" \
  -H "Content-Type: image/jpeg"
```

## 참고

- 필수 환경 변수가 없으면 서버가 시작 시 종료됩니다.
- `CDN_ENDPOINT`를 설정하면 응답에 `cdnUrl`이 포함됩니다.
