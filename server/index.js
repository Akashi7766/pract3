const express = require("express");
const cors = require("cors");
const multer = require("multer");
const dotenv = require("dotenv");
const {
  S3Client,
  PutObjectCommand,
  ListObjectsV2Command,
  GetObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Store uploaded files temporarily in memory before streaming to S3
const upload = multer({ storage: multer.memoryStorage() });

const BUCKET_NAME = process.env.S3_BUCKET_NAME;

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

// 1. List all files in S3 grouped by username folder
app.get("/api/files", async (req, res) => {
  try {
    const command = new ListObjectsV2Command({ Bucket: BUCKET_NAME });
    const data = await s3Client.send(command);

    const grouped = {};
    (data.Contents || []).forEach((item) => {
      if (item.Key.endsWith("/")) return;

      const hasFolder = item.Key.includes("/");
      const folder = hasFolder ? item.Key.split("/")[0] : "root (manual uploads)";
      const filename = hasFolder ? item.Key.split("/").slice(1).join("/") : item.Key;

      if (!grouped[folder]) grouped[folder] = [];
      grouped[folder].push({
        key: item.Key,
        filename,
        sizeKb: (item.Size / 1024).toFixed(2),
        lastModified: item.LastModified,
      });
    });

    res.json({ bucket: BUCKET_NAME, folders: grouped });
  } catch (err) {
    console.error("List error:", err);
    res.status(500).json({ error: err.message });
  }
});

// 2. Part 1: Upload multiple files into <username>/ folder in S3
app.post("/api/upload", upload.array("files", 10), async (req, res) => {
  try {
    const rawUsername = (req.body.username || "").trim();
    if (!rawUsername) {
      return res.status(400).json({ error: "Username is required." });
    }
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "Please select at least one file." });
    }

    // Sanitize folder name so S3 key stays clean
    const safeUsername = rawUsername.replace(/[^a-zA-Z0-9_-]/g, "_");

    for (const file of req.files) {
      const safeFileName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
      const s3Key = `${safeUsername}/${safeFileName}`;

      await s3Client.send(
        new PutObjectCommand({
          Bucket: BUCKET_NAME,
          Key: s3Key,
          Body: file.buffer,
          ContentType: file.mimetype,
        })
      );
    }

    res.json({
      message: `Uploaded ${req.files.length} file(s) to folder "${safeUsername}/"`,
    });
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ error: err.message });
  }
});

// 3. Part 2: Generate time-limited Pre-Signed URL
app.post("/api/presigned-url", async (req, res) => {
  try {
    const { key, expiresInSeconds } = req.body;
    if (!key || !expiresInSeconds) {
      return res.status(400).json({ error: "File key and expiration time are required." });
    }

    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });

    const url = await getSignedUrl(s3Client, command, {
      expiresIn: Number(expiresInSeconds),
    });

    res.json({ url });
  } catch (err) {
    console.error("Presigned URL error:", err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`S3 Backend running on http://localhost:${PORT}`);
});