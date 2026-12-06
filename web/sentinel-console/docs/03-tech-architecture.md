# 03 // CÔNG NGHỆ BÊN TRONG & TECH ARCHITECTURE
## SENTINEL v3.0 -- Dual-Runtime Security Kernel, WebGL2 Engine & Hardened DevSecOps

> Tài liệu này bóc tách chính xác phiên bản thư viện, kiến trúc mô-đun Frontend/Backend, các thuật toán bảo mật lõi, 6 custom GLSL shaders, chiến lược chống lag 60 FPS trên SwiftShader/GPU thực và cơ chế bảo mật OWASP Strict CSP.
> This dossier documents the exact technology versions, modular dual-runtime architecture, cryptographic/AST security engines, 6 custom GLSL shaders, 60 FPS WebGL2/SwiftShader pacing strategy, and OWASP CSP / container hardening.

---

## 1. Bảng Công Nghệ Thực Tế / Verified Technology Stack

### Frontend Tactical Console (`web/sentinel-console/package.json`)
| Layer | Package / Tool | Exact Version | Role in System |
| :--- | :--- | :--- | :--- |
| UI Framework | `react`, `react-dom` | `^19.1.0` | Component tree, `React.lazy` + `Suspense` code-splitting, `createPortal` overlays |
| Type System | `typescript` | `^5.8.3` | Strict mode (`ES2022`, `moduleResolution: "bundler"`, `noEmit: true`) |
| 3D / WebGL2 | `three`, `@types/three` | `^0.176.0` | NORAD 5-Gate Optical Airlock Tunnel, PBR Foundry, 6 custom GLSL shaders, Living Actors |
| Styling | `tailwindcss`, `@tailwindcss/vite` | `^4.1.4` | Atomic NORAD obsidian/emerald styling, zero `backdrop-blur`, print A4 stylesheet |
| Iconography | `lucide-react` | `^0.511.0` | Crisp vector icons (strictly zero UI emojis / dingbats) |
| Build & Bundler | `vite`, `@vitejs/plugin-react` | `^6.3.5`, `^4.4.1` | `base: "./"`, normalized Windows `manualChunks`, `?raw` markdown asset imports |
| Test Runner | `vitest`, `jsdom` | `^3.1.3`, `^26.1.0` | Unit, golden-vector parity, CSP/SAST, i18n parity, smoothness, and docs tests |

### Backend Guardrail Kernel (`services/sentinel-guard-python/requirements.txt`)
| Layer | Package / Tool | Exact Version | Role in System |
| :--- | :--- | :--- | :--- |
| Runtime | Python (`python:3.12-slim`) | `3.12` | Hardened non-root container runtime (`sentinel` user, `read_only: true`, `cap_drop: ALL`) |
| API Framework | `fastapi` | `0.115.12` | OpenAPI 3.1.0 REST Gateway (`v3.0.0`, 12 endpoints) |
| Schema Validation | `pydantic` | `2.11.3` | Strict request models (`InspectRequest`, `PolicyEvalRequest`, `CircuitBreakerRequest`, ...) |
| ASGI Server | `uvicorn` | `0.34.2` | Production ASGI serving on port `8000` with `/health` check |
| Verification | `pytest`, `httpx` | `8.3.5`, `0.28.1` | 103 backend tests including cross-runtime `tests/golden_vectors.json` verification |

---

## 2. Sơ Đồ Kiến Trúc Hệ Thống / System Architecture Blueprint

```text
+-----------------------------------------------------------------------------------+
|               WEB CONSOLE (React 19 + Vite 6 + Three.js r176 WebGL2)              |
|  web/sentinel-console/  [Strict OWASP CSP | Zero External CDN | Bilingual EN/VI]  |
+-----------------------------------------+-----------------------------------------+
|  T=0 Hero Chunks (<= 4 chunks)          |  Deferred / On-Demand Lazy Chunks       |
|  - react        (react, react-dom)      |  - workbench-deep  (5 Security Labs +   |
|  - three        (Three.js r176 core)    |    canaryEngine.ts + policyEngine.ts)   |
|  - graphics-aaa (ZeroTrustPerimeter3D,  |  - project-docs    (ProjectDocsDrawer + |
|    firewallShaders, proceduralPbr,      |    4 standalone docs/*.md via ?raw)     |
|    proceduralPmrem, livingActors,       |                                         |
|    studioStageRuntime)                  |                                         |
+--------------------+--------------------+--------------------+--------------------+
                     | Deterministic Dual-Runtime Parity       |
                     | Verified by tests/golden_vectors.json   |
                     | (schema: sentinel.golden_vectors/v11.0) |
                     v                                         v
+-----------------------------------------------------------------------------------+
|         PYTHON 3.12 FASTAPI GUARDRAIL KERNEL (services/sentinel-guard-python)     |
|  OpenAPI 3.1.0 Contract: openapi/openapi.yaml | Hardened Docker (non-root, RO)    |
+-----------------------------------------------------------------------------------+
|  app/engine.py         | 5-Gate Firewall, MCP SHA-256 Pinning, Action-Bound HITL, |
|                        | Merkle SIEM Audit Chain, LLM10 Token Circuit Breaker     |
|  app/canary_engine.py  | SNTL-CNRY-<16HEX> Traps, 6-Channel Leak + Semantic DLP,  |
|                        | EU AI Act Art. 15 & NIST AI RMF 2.0 Compliance Scorecard |
|  app/policy_engine.py  | Fail-Closed RBAC Sandbox, Lexical SQL Read-Only AST,     |
|                        | Spend/Rate Budgets, SSRF HTTPS Egress Guard, YAML Export |
+-----------------------------------------------------------------------------------+
```

---

## 3. Phân Rã Mô-Đun & API Contract / Modular Breakdown & REST Endpoints

### Backend REST API (`services/sentinel-guard-python/app/main.py` & `openapi/openapi.yaml`)
- `GET /health`: Kiểm tra trạng thái sống, số lượng bản ghi SIEM, tính toàn vẹn chuỗi băm, `audit_merkle_root` và `policy_digest_sha256`.
- `POST /api/v1/inspect`: Chạy kiểm tra nội dung qua đủ 5 cổng L1-L5 và trả về phong bì XML cô lập Nonce.
- `POST /api/v1/mcp/verify`: Đối chiếu giá trị băm SHA-256 chuẩn hóa của manifest công cụ MCP để chặn rug-pull.
- `POST /api/v1/approvals/request` & `POST /api/v1/approvals/{ticket_id}/decide`: Tạo và phê duyệt phiếu HITL gắn băm tham số (trả HTTP `403 ACTION_DIGEST_MISMATCH` nếu phát hiện sửa đổi TOCTOU).
- `GET /api/v1/audit/verify`: Xác minh toàn bộ chuỗi băm SIEM và trả về Merkle Root hiện hành.
- `POST /api/v1/sentinel/circuit-breaker`: Đánh giá cầu dao Token-Rate (`CLOSED`, `HALF_OPEN`, `OPEN`).
- `POST /api/v1/sentinel/canary-inject`, `POST /api/v1/sentinel/canary-check`, `GET /api/v1/sentinel/compliance`: Gài bẫy Canary, quét rò rỉ 6 kênh + Semantic DLP và tính bảng điểm EU AI Act / NIST.
- `POST /api/v1/sentinel/policy-eval` & `GET /api/v1/sentinel/policy-yaml`: Đánh giá lệnh gọi công cụ trong sandbox 5 cổng và xuất cấu hình YAML.

### Các Động Cơ Thuật Toán Lõi / Core Security Engines (`src/engines/` <-> `app/`)
1. **Pure SHA-256 & Canonical Digest (`sentinelEngine.ts`)**: Triển khai thuần Bitwise SHA-256 không phụ thuộc WebCrypto async để hoạt động đồng bộ tức thì và khớp bit-for-bit với `hashlib.sha256` của Python; sắp xếp khóa JSON đệ quy (`canonicalDigest`) trước khi băm.
2. **5-Gate Prompt & Context Firewall**:
   - **L1 Normalizer**: Chuẩn hóa NFKC và bóc sạch ký tự zero-width (`U+200B..U+200F`, `U+202A..U+202E`, `U+2060..U+206F`, `U+FEFF`) cùng Unicode Tag Block (`U+E0000..U+E007F`).
   - **L2 Recursive Scanner**: Quét 5 luật (`INJ-01`, `INJ-02`, `EXFIL-01`, `SQLI-TOOL-01`, `DELIM-01`) trên văn bản gốc lẫn các token Base64 giải mã đệ quy (`depth <= 1`, tỷ lệ ký tự in được `>= 85%`).
   - **L3 PII & Entropy Vault**: Che khóa API đám mây, thẻ PAN, CCCD Việt Nam (`0\d{11}`), email, đồng thời phát hiện chuỗi bí mật chưa định danh có **Shannon Entropy >= 4.2 bits/ch** trên `>= 3` lớp ký tự (độ dài `24..64`).
   - **L4 Cryptographic Nonce Partitioning**: Bao gói nội dung không tin cậy trong cặp thẻ mở/đóng gắn Nonce ngẫu nhiên để vô hiệu hóa tấn công thoát dấu phân cách.
   - **L5 Action-Bound HITL & Merkle SIEM**: Đóng gói phiếu duyệt gắn `actionDigest` SHA-256 cho nhóm công cụ rủi ro cao (`wire_transfer`, `execute_sql_write`, `deploy_production`, `modify_iam_policy`, `send_external_email`), ghi sổ cái nối băm và tính cây Merkle dùng tiền tố phân tách miền `LEAF:` / `NODE:` (chống tấn công second-preimage).
3. **Canary Honey-Token & Semantic DLP (`canaryEngine.ts`)**: Dẫn xuất mã `SNTL-CNRY-<16HEX>` từ chuỗi `SENTINEL_CANARY_V3|<tenant>|<session>|<class>`, phát hiện rò rỉ trên 6 kênh (`VERBATIM`, `BASE64`, `HEX`, `URL_BEACON`, `OBFUSCATED`, `SEMANTIC_DLP`) kết hợp 7 quy tắc DLP ngữ nghĩa.
4. **Lexical SQL Read-Only AST & SSRF Egress Judge (`policyEngine.ts`)**: Bộ tách từ SQL tự viết (bỏ qua comment `--`, `#`, `/* ... */`, xử lý chuỗi có escape `''`), chặn truy vấn đa câu lệnh (`;`), chặn 27 từ khóa ghi/DDL (`INSERT`, `DELETE`, `DROP`, `ALTER`, `COPY`, `PRAGMA`, ...), chặn writable CTE và chặn 12 hàm nguy hiểm cấp máy chủ (`PG_READ_FILE`, `XP_CMDSHELL`, `DBLINK`, `UTL_HTTP`, ...). Bộ kiểm tra Egress chặn mọi host nội bộ/SSRF (`localhost`, `169.254.169.254`, `metadata.google.internal`, dải IP riêng) và bắt buộc HTTPS.

---

## 4. Kiến Trúc Đồ Họa 3D & 6 Custom GLSL Shaders / 3D Graphics Pipeline

| Shader Tag (`src/graphics/firewallShaders.ts`) | Kỹ Thuật & Vai Trò / Technique & Visual Function |
| :--- | :--- |
| `AirlockGateShockwaveGLSL` | Lưới lục giác SDF (`hexEdge`), tia quét laser dọc, sóng xung kích hướng tâm tại `uImpactUv`, chuyển màu mượt theo trạng thái sạch / HITL / chặn. |
| `TunnelOpticalDeckGLSL` | Rãnh quang học sàn hầm có hai làn xung truyền tin trái-phải và 5 vùng phản xạ sáng khớp tọa độ `uGateXs[5]` của các cổng bên trên. |
| `VaultSectionCutawayGLSL` | Mặt cắt kiến trúc thuần fragment shader (`dot(vWorldPos, uClipPlane.xyz) + uClipPlane.w < 0 -> discard`) kèm họa tiết mặt cắt poche và viền phát sáng -- tuyệt đối **0 `renderer.clippingPlanes`**. |
| `OpticalBeamStreamGLSL` | Chùm ống dẫn token phát xạ cộng (`AdditiveBlending`) và cung tia đánh chặn đỏ chuyển hướng payload sang Buồng Cách Ly. |
| `LlmCoreShieldGLSL` | Khối cầu tinh thể Fresnel (`pow(1 - abs(dot(N, V)), 2.5)`) + lưới kinh/vĩ độ bao quanh Két Lõi LLM, chuyển đỏ rực khi xảy ra MCP Rug-Pull. |
| `BunkerChamberBackdropGLSL` | Vòm không gian hầm ngầm NORAD chuyển mượt giữa tông carbon-graphite tối và ánh sáng Floodlight chẩn đoán. |

- **Procedural PBR Foundry (`proceduralPbrFoundry.ts`)**: Tổng hợp 7 bộ vật liệu PBR không cần ảnh mạng (`Forged Carbon`, `Brushed Titanium`, `Champagne Gold`, `Anodized Obsidian`, `Optical Breadboard`, `Architectural Concrete`, `Copper PCB`) bằng nhiễu FBM tuần hoàn = **28 `DataTexture`** (`128px` trên SwiftShader, `256px` trên GPU thực) + **2 PMREM IBL** dựng sẵn (`ObsidianLabPMREM`, `DiagnosticFloodPMREM`).
- **InstancedMesh Batching**: Gộp draw-call cho 12 sườn hầm thép (`ribInstanced`), 24 dải LED sàn (`ledInstanced`), 18 mảnh vỡ cách ly (`shardInstanced`), 48 gói token (`packetInstanced`) và 36 tia lửa va chạm (`sparkInstanced`).

---

## 5. Chiến Lược 60 FPS, Chống Lag SwiftShader & 0 PointLight

Lớp `StudioStageRuntime` (`src/graphics/studioStageRuntime.ts`) thực thi kỷ luật hiệu năng cấp studio:

1. **Tuyệt đối 0 `PointLight` (Zero PointLights)**: Toàn cảnh chỉ sử dụng `1 HemisphereLight` + `2 DirectionalLight` (key + rim) kết hợp PMREM IBL và vật liệu phát xạ `emissive`, loại bỏ hoàn toàn chi phí tính toán phân mảnh đèn điểm trong shader.
2. **Phát Hiện Tầng Phần Cứng Tự Động (`detectRenderTier`)**: Truy vấn `WEBGL_debug_renderer_info` để phân tách:
   - `balanced-swiftshader` (SwiftShader / llvmpipe / software rasterizer): Giới hạn `maxDpr = 1.0`, `shadowMapSize = 512`, tắt `shadowMap.autoUpdate` (chỉ cập nhật khi `invalidateShadows()`), dùng `setTimeout(140ms)` nhường luồng cho Chromium compositor và dùng hàng rào đồng bộ **WebGL2 `fenceSync` / `clientWaitSync`** chống nghẽn hàng đợi GPU.
   - `high-gpu`: Hỗ trợ `PCFSoftShadowMap`, giới hạn DPR thích ứng (`<= 1.25` trên GPU tích hợp Intel/Radeon, `<= 1.5` trên GPU rời) và tự động hạ cấp chất lượng (`stepDownHardwareQuality`) nếu có 6 khung hình liên tiếp vượt `24ms`.
3. **Tạm Dừng Thông Minh 0% GPU**: Tự động ngắt vòng lặp render khi:
   - Tab trình duyệt bị ẩn (`visibilitychange` / `document.hidden`).
   - Canvas trôi khỏi khung nhìn (`IntersectionObserver` với `threshold: 0.05`).
   - Người dùng đang cuộn trang nhanh (`wheel`/`scroll` burst pause `220ms`).
   - Modal tài liệu đang mở (sự kiện tùy biến `tvt:pause-bg-webgl` với `{ detail: { paused: true } }`).
4. **Độ Ổn Định Bộ Nhớ & Khung Hình**:
   - Bỏ qua 2 khung hình biên dịch shader đầu tiên (`frameCounter > 2`), làm mượt FPS bằng EMA và kẹp trần `Math.min(60, ...)` cùng `clampDeltaTime(dt, 0.05)`.
   - Cấp phát sẵn `StageScratchPool` (Vector3, Vector2, Matrix4, Quaternion, Color, Raycaster) -> **0 cấp phát rác GC mỗi khung hình**.
   - Giải phóng triệt để khi unmount qua `DisposableRegistry.disposeAll()` + `scene.traverse()` xóa toàn bộ geometry, material, texture slot và `renderer.dispose()`.
   - `preserveDrawingBuffer: false`, `setSize(width, height, false)` và gắn canvas bằng `container.replaceChildren(canvas)`.

---

## 6. OWASP Strict CSP, Zero-SAST & Đóng Gói Tối Ưu

- **OWASP Strict CSP (`index.html`)**:
  ```text
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self';
  object-src 'none'; base-uri 'self'; form-action 'self';
  ```
  Không `unsafe-eval`, không `frame-ancestors` trong meta, không tải font/thư viện từ CDN bên ngoài.
- **Zero-SAST & Zero-Backdrop-Blur**: Bộ test tự động (`securityAndI18nGuards.test.ts`) quét toàn bộ mã nguồn đảm bảo 0 `.innerHTML`, 0 `dangerouslySetInnerHTML`, 0 `eval`, 0 `new Function`, 0 `document.write`, 0 `backdrop-blur`, 0 UI emoji. Trình đọc tài liệu `ProjectDocsDrawer.tsx` phân tích cú pháp Markdown và render 100% bằng React JSX thuần.
- **Container Hardening (`Dockerfile` + `docker-compose.yml`)**: Chạy với user hệ thống `sentinel` không đặc quyền (`/usr/sbin/nologin`), root filesystem chỉ đọc (`read_only: true` + `tmpfs: /tmp`), `no-new-privileges:true` và `cap_drop: ALL`.
- **Anti-Scroll-Trap CSS (Rule 12)**: `overflow-x: clip` trên `html, body`; chỉ áp dụng `overscroll-behavior: contain` trên khung cuộn nội bộ `.scroll-contain`; zoom 3D bắt buộc giữ phím bổ trợ `Ctrl/Cmd/Alt`.
