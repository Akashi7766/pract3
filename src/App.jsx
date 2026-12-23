import { useState, useEffect } from "react";

const API_BASE = "http://localhost:5000/api";

export default function App() {
  const [bucketName, setBucketName] = useState("");
  const [folders, setFolders] = useState({});
  const [username, setUsername] = useState("");
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState(null);

  const [durations, setDurations] = useState({});
  const [presignedData, setPresignedData] = useState(null);

  const fetchFiles = async () => {
    try {
      const res = await fetch(`${API_BASE}/files`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load files");
      setBucketName(data.bucket);
      setFolders(data.folders || {});
    } catch (err) {
      setStatus({ type: "error", text: err.message });
    }
  };

  useEffect(() => {
    fetchFiles();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!username.trim()) {
      return setStatus({ type: "error", text: "Please enter a username." });
    }
    if (selectedFiles.length === 0) {
      return setStatus({ type: "error", text: "Please choose 4 to 5 files." });
    }

    const formData = new FormData();
    formData.append("username", username.trim());
    for (const file of selectedFiles) {
      formData.append("files", file);
    }

    setUploading(true);
    setStatus(null);
    try {
      const res = await fetch(`${API_BASE}/upload`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      setStatus({ type: "success", text: data.message });
      setSelectedFiles([]);
      e.target.reset();
      fetchFiles();
    } catch (err) {
      setStatus({ type: "error", text: err.message });
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateLink = async (fileKey) => {
    const { value = 5, unit = "minutes" } = durations[fileKey] || {};
    const multipliers = { seconds: 1, minutes: 60, hours: 3600 };
    const expiresInSeconds = Number(value) * multipliers[unit];

    try {
      const res = await fetch(`${API_BASE}/presigned-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: fileKey, expiresInSeconds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate link");

      setPresignedData({
        url: data.url,
        key: fileKey,
        expiryLabel: `${value} ${unit}`,
      });
    } catch (err) {
      setStatus({ type: "error", text: err.message });
    }
  };

  const updateDuration = (fileKey, field, val) => {
    setDurations((prev) => ({
      ...prev,
      [fileKey]: {
        value: prev[fileKey]?.value ?? 5,
        unit: prev[fileKey]?.unit ?? "minutes",
        [field]: val,
      },
    }));
  };

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <h1 style={styles.title}>AWS S3 Storage Dashboard</h1>
        <p style={styles.subtitle}>
          Connected Bucket: <strong>{bucketName || "Loading..."}</strong>
        </p>

        {status && (
          <div
            style={{
              ...styles.alert,
              backgroundColor: status.type === "error" ? "#fee2e2" : "#dcfce7",
              color: status.type === "error" ? "#991b1b" : "#166534",
              borderColor: status.type === "error" ? "#fca5a5" : "#86efac",
            }}
          >
            {status.text}
          </div>
        )}

        {presignedData && (
          <div style={{ ...styles.card, borderColor: "#22c55e", background: "#f0fdf4" }}>
            <h3 style={{ margin: "0 0 8px", color: "#15803d" }}>
              Pre-Signed URL Ready (Expires in {presignedData.expiryLabel})
            </h3>
            <p style={{ margin: "0 0 10px", fontSize: "14px", color: "#0f172a" }}>
              File: <code style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px" }}>{presignedData.key}</code>
            </p>
            <div style={{ display: "flex", gap: "8px" }}>
              <input
                type="text"
                readOnly
                value={presignedData.url}
                style={{ ...styles.input, flex: 1 }}
              />
              <button
                type="button"
                style={styles.secondaryBtn}
                onClick={() => {
                  navigator.clipboard.writeText(presignedData.url);
                  alert("Copied to clipboard!");
                }}
              >
                Copy
              </button>
              <a
                href={presignedData.url}
                target="_blank"
                rel="noreferrer"
                style={styles.primaryLinkBtn}
              >
                Open File
              </a>
            </div>
          </div>
        )}

        <div style={styles.card}>
          <h2 style={styles.cardHeader}>Part 1: Upload Files to User Folder</h2>
          <form onSubmit={handleUpload} style={styles.formRow}>
            <div style={{ flex: 1 }}>
              <label style={styles.label}>Username (Folder Name)</label>
              <input
                type="text"
                placeholder="e.g. kashif"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={styles.input}
                required
              />
            </div>

            <div style={{ flex: 1.5 }}>
              <label style={styles.label}>Select Files (Choose 4–5 files)</label>
              <input
                type="file"
                multiple
                onChange={(e) => setSelectedFiles(Array.from(e.target.files))}
                style={styles.input}
                required
              />
            </div>

            <button type="submit" disabled={uploading} style={styles.primaryBtn}>
              {uploading ? "Uploading..." : `Upload (${selectedFiles.length})`}
            </button>
          </form>
        </div>

        <div style={styles.card}>
          <h2 style={styles.cardHeader}>
            Part 2: S3 Explorer &amp; Pre-Signed URL Generator
          </h2>

          {Object.keys(folders).length === 0 ? (
            <p style={{ color: "#64748b" }}>No files found in bucket yet.</p>
          ) : (
            Object.entries(folders).map(([folderName, files]) => (
              <div key={folderName} style={{ marginTop: "20px" }}>
                <h4 style={styles.folderHeading}>Folder: {folderName}/</h4>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>File Name</th>
                      <th style={styles.th}>Size</th>
                      <th style={styles.th}>Create Pre-Signed URL (Duration)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {files.map((file) => {
                      const d = durations[file.key] || { value: 5, unit: "minutes" };
                      return (
                        <tr key={file.key}>
                          <td style={styles.td}>{file.filename}</td>
                          <td style={styles.td}>{file.sizeKb} KB</td>
                          <td style={styles.td}>
                            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                              <input
                                type="number"
                                min="1"
                                max="10080"
                                value={d.value}
                                onChange={(e) =>
                                  updateDuration(file.key, "value", e.target.value)
                                }
                                style={{ ...styles.input, width: "75px" }}
                              />
                              <select
                                value={d.unit}
                                onChange={(e) =>
                                  updateDuration(file.key, "unit", e.target.value)
                                }
                                style={{ ...styles.input, width: "110px" }}
                              >
                                <option value="seconds">Seconds</option>
                                <option value="minutes">Minutes</option>
                                <option value="hours">Hours</option>
                              </select>
                              <button
                                type="button"
                                style={styles.primaryBtn}
                                onClick={() => handleGenerateLink(file.key)}
                              >
                                Get URL
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    width: "100%",
    backgroundColor: "#f1f5f9",
    padding: "32px 16px",
    boxSizing: "border-box",
    fontFamily: "system-ui, -apple-system, sans-serif",
    color: "#0f172a",
  },
  container: { maxWidth: "920px", margin: "0 auto" },
  title: { margin: 0, fontSize: "28px", color: "#0f172a" },
  subtitle: { margin: "4px 0 24px", color: "#475569" },
  alert: {
    padding: "12px 16px",
    borderRadius: "8px",
    border: "1px solid",
    marginBottom: "20px",
    fontWeight: 500,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: "10px",
    padding: "20px",
    marginBottom: "24px",
    border: "1px solid #e2e8f0",
    boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
    color: "#0f172a",
  },
  cardHeader: { margin: "0 0 16px", fontSize: "18px", color: "#1e293b" },
  formRow: { display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap" },
  label: {
    display: "block",
    fontSize: "13px",
    fontWeight: 600,
    marginBottom: "6px",
    color: "#1e293b",
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "8px 10px",
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    fontSize: "14px",
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  primaryBtn: {
    padding: "9px 16px",
    backgroundColor: "#2563eb",
    color: "#ffffff",
    border: "none",
    borderRadius: "6px",
    fontWeight: 600,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  secondaryBtn: {
    padding: "9px 14px",
    backgroundColor: "#e2e8f0",
    color: "#0f172a",
    border: "none",
    borderRadius: "6px",
    fontWeight: 600,
    cursor: "pointer",
  },
  primaryLinkBtn: {
    padding: "9px 14px",
    backgroundColor: "#16a34a",
    color: "#ffffff",
    textDecoration: "none",
    borderRadius: "6px",
    fontWeight: 600,
    whiteSpace: "nowrap",
  },
  folderHeading: {
    margin: "0 0 8px",
    color: "#334155",
    background: "#f8fafc",
    padding: "6px 10px",
    borderRadius: "6px",
  },
  table: { width: "100%", borderCollapse: "collapse", fontSize: "14px", color: "#0f172a" },
  th: {
    textAlign: "left",
    padding: "10px",
    borderBottom: "2px solid #e2e8f0",
    color: "#475569",
  },
  td: { padding: "10px", borderBottom: "1px solid #e2e8f0", color: "#0f172a" },
};