require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");

const {
  BlobServiceClient,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
  BlobSASPermissions,
  SASProtocol,
} = require("@azure/storage-blob");

const app = express();
app.use(cors());
app.use(express.json());

// ===== Azure Blob setup =====
const accountName = process.env.AZURE_STORAGE_ACCOUNT;
const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
const containerName = process.env.AZURE_STORAGE_CONTAINER;
const cdnEndpoint = process.env.CDN_ENDPOINT;
const sasExpMinutes = parseInt(process.env.SAS_EXP_MINUTES || "10", 10);

if (!accountName || !accountKey || !containerName) {
  console.error("Missing env vars. Check AZURE_STORAGE_ACCOUNT / KEY / CONTAINER.");
  process.exit(1);
}

const sharedKeyCredential = new StorageSharedKeyCredential(accountName, accountKey);
const blobServiceClient = new BlobServiceClient(
  `https://${accountName}.blob.core.windows.net`,
  sharedKeyCredential
);

function toIsoNoMillis(date) {
  // Azure SDK는 Date 객체를 그대로 써도 되지만, 로그 보기 편하게.
  return new Date(date.getTime() - date.getMilliseconds()).toISOString();
}

function makeUploadSasForBlob({ blobName }) {
  const now = new Date();
  const startsOn = new Date(now.getTime() - 60 * 1000); // clock skew 대비 1분 전부터
  const expiresOn = new Date(now.getTime() + sasExpMinutes * 60 * 1000);

  // 업로드 전용 권한: Create + Write
  // 삭제 테스트까지 필요하면 permissions에 "d"를 추가해도 됨(권장X, 테스트 때만)
  const permissions = BlobSASPermissions.parse("cw");

  const sas = generateBlobSASQueryParameters(
    {
      containerName,
      blobName,
      permissions,
      protocol: SASProtocol.Https,
      startsOn,
      expiresOn,
      // contentType 제한 같은 건 SAS로 강제하기 애매해서 서버/클라이언트에서 검증 권장
    },
    sharedKeyCredential
  ).toString();

  const blobUrl = `https://${accountName}.blob.core.windows.net/${containerName}/${encodeURI(blobName)}`;
  const uploadUrl = `${blobUrl}?${sas}`;

  return {
    blobName,
    blobUrl,
    uploadUrl,
    validFrom: toIsoNoMillis(startsOn),
    expiresAt: toIsoNoMillis(expiresOn),
    permissions: "cw",
  };
}

// 사진 업로드용 SAS 발급 API
// 공용 이미지 업로드 SAS 발급 (uploads/images/ 아래로만)
app.post("/uploads/images/prepare", async (req, res) => {
  const exts = req.body?.extensions;
  const count = exts?.length;
  if (exts !== undefined) {
    if (!Array.isArray(exts) || exts.some((x) => typeof x !== "string")) {
      return res.status(400).json({ error: "exts must be string array" });
    }
  }

  const containerClient = blobServiceClient.getContainerClient(containerName);
  const exists = await containerClient.exists();
  if (!exists) {
    await containerClient.create().catch(() => {});
  }

  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, "0");

  const uploads = [];
  for (let i = 0; i < count; i++) {
    const ext = (exts?.[i] || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const imageId = uuidv4();
    const blobName = `images/${yyyy}/${mm}/${imageId}.${ext}`;

    const sasInfo = makeUploadSasForBlob({ blobName });

    // ✅ CDN URL은 /{container}/{blobName} 형태로?
    const cdnUrl = cdnEndpoint
      ? `${cdnEndpoint}/${containerName}/${blobName}`
      : null;

    uploads.push({
      ...sasInfo, // blobName, blobUrl, uploadUrl, expiresAt...
      cdnUrl,
    });
  }

  res.json({ container: containerName, uploads });
});

const port = parseInt(process.env.PORT || "3000", 10);
app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
