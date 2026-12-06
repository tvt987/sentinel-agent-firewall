# 04 // KỸ NĂNG KỸ THUẬT ĐÃ DÙNG & ENGINEERING SKILLS MATRIX
## SENTINEL v3.0 -- Solution Architect & Master Engineering Evidence Map

> Bảng tổng hợp các năng lực kỹ thuật cấp Solution Architect & Senior/Master được chứng minh trực tiếp bằng mã nguồn thực thi trong dự án `sentinel-agent-firewall`.
> This matrix maps concrete Solution Architect and Senior/Master engineering skills directly to verified implementation artifacts inside `sentinel-agent-firewall`.

---

## 1. Ma Trận Năng Lực Tổng Quan / Core Competency Matrix

| Lĩnh Vực / Engineering Domain | Kỹ Năng Cốt Lõi / Demonstrated Skills | Tệp Bằng Chứng Thực Thi / Codebase Evidence | Mức Độ / Depth |
| :--- | :--- | :--- | :--- |
| **AI Security & Zero-Trust Architecture** | Phòng thủ 5 lớp OWASP LLM01-10 & ASI01-10, chuẩn hóa Unicode Tag-Block, chống MCP Rug-Pull, bẫy Canary 6 kênh, chống TOCTOU, tường lửa SSRF. | `sentinelEngine.ts`, `canaryEngine.ts`, `policyEngine.ts`, `app/engine.py`, `app/canary_engine.py`, `app/policy_engine.py`, `docs/ADR-001..003` | Master / Architect |
| **Applied Cryptography & Integrity** | Cài đặt thuần SHA-256 bit-level đồng nhất TS/Python, Canonical JSON Digest, Merkle Tree (`LEAF:`/`NODE:` domain separation) & Inclusion Proofs, SARIF 2.1.0. | `sha256Hex`, `canonicalDigest`, `computeAuditMerkleRoot`, `buildMerkleInclusionProof`, `verifyMerkleInclusionProof`, `buildSarifReport` | Senior+ / Master |
| **Compiler / Lexical Analysis** | Viết bộ tách từ & phân tích cú pháp SQL Read-Only AST không phụ thuộc thư viện ngoài; chặn DDL/DML, đa câu lệnh, writable CTE & hàm hệ thống DB. | `inspectSqlReadonlyAst` (`policyEngine.ts`), `inspect_sql_readonly_ast` (`app/policy_engine.py`) | Senior+ |
| **Real-Time 3D Graphics & GLSL** | Three.js r176 WebGL2, 6 custom GLSL vertex/fragment shaders (SDF hex grid, cutaway shader không dùng clippingPlanes, Fresnel shield), Procedural PBR Foundry (FBM -> 28 DataTextures), Dual PMREM IBL. | `firewallShaders.ts`, `proceduralPbrFoundry.ts`, `proceduralPmrem.ts`, `ZeroTrustPerimeter3D.tsx`, `livingSentinelActors.ts` | Master |
| **Browser Performance & Frame Pacing** | Kiến trúc `StudioStageRuntime` 2 tầng GPU/SwiftShader, WebGL2 `fenceSync`, 0 PointLights, 0 GC per-frame (`StageScratchPool`), InstancedMesh batching, pause theo Visibility / Intersection / Scroll / Modal (`tvt:pause-bg-webgl`). | `studioStageRuntime.ts`, `vite.config.ts`, `index.css`, `wave9Smoothness.test.ts` | Master |
| **Frontend Architecture & UI/UX** | React 19 + TypeScript strict, code-splitting (`React.lazy` + Rollup `manualChunks`), thuần JSX Markdown parser (0 `dangerouslySetInnerHTML`), song ngữ 100% EN/VI, responsive 0px overflow. | `App.tsx`, `WorkbenchDeep.tsx`, `ProjectDocsDrawer.tsx`, `translations.ts` | Senior+ / Master |
| **Backend API & DevSecOps** | Python 3.12 FastAPI + Pydantic v2, đặc tả OpenAPI 3.1.0, container hardened non-root/read-only/`cap_drop: ALL`, GitHub Actions CI/CD đa job + GitHub Pages. | `app/main.py`, `openapi/openapi.yaml`, `Dockerfile`, `docker-compose.yml`, `.github/workflows/ci-and-deploy.yml` | Senior+ / Master |
| **Quality Assurance & Testing Rigor** | Kiểm thử hợp đồng liên ngôn ngữ (`golden_vectors.json`), tự động hóa quét CSP/SAST/Zero-Emoji/i18n parity, kiểm thử mượt mà 60 FPS và Playwright visual QA đa độ phân giải. | 103 `pytest` + 115+ `vitest` (`goldenVectors.test.ts`, `securityAndI18nGuards.test.ts`, `wave9Smoothness.test.ts`, `projectDocs.test.ts`) | Master |

---

## 2. Phân Tích Chuyên Sâu Theo Trụ Cột Kỹ Thuật / Deep-Dive Skill Breakdown

### Trụ Cột 1: Kiến Trúc Bảo Mật AI & Mật Mã Ứng Dụng / AI Security & Applied Cryptography
- **Thiết kế Dual-Runtime Parity có kiểm chứng toán học**: Xây dựng hai động cơ độc lập bằng TypeScript (trình duyệt) và Python 3.12 (FastAPI) nhưng bảo đảm khớp kết quả 100% bằng bộ `tests/golden_vectors.json` (`v11.0`) — bao gồm cả mã băm hành động `expectedActionDigest`, mã băm chính sách `expectedDefaultPolicyDigest`, mã bẫy Canary và kết quả phân tích SQL AST.
- **Lập trình phòng thủ Fail-Closed & Anti-TOCTOU**: Không bao giờ tin cậy tham số gửi lại lúc thực thi; mọi quyết định phê duyệt HITL đều tính lại `canonicalDigest` của đối tượng tham số theo thứ tự khóa đã sắp xếp và từ chối ngay (`403 ACTION_DIGEST_MISMATCH`) nếu sai lệch dù chỉ 1 ký tự.
- **Phân tích Entropy & Phát hiện rò rỉ đa kênh**: Kết hợp lý thuyết thông tin (**Shannon Entropy `H(x) = -sum(p * log2(p))` >= 4.2 bits/ch**) với giải mã Base64 đệ quy và quét 6 kênh Canary (Verbatim, Base64, Hex, URL Beacon, Obfuscated, Semantic DLP) để phát hiện cả những chuỗi bí mật không có định dạng tiền tố cố định.
- **Tư duy kiến trúc có tài liệu hóa (ADR Discipline)**: Ghi nhận đầy đủ bối cảnh, đánh đổi kỹ thuật và hệ quả qua 3 bản Architecture Decision Records (`ADR-001`, `ADR-002`, `ADR-003`) song hành với đặc tả `OpenAPI 3.1.0`.

### Trụ Cột 2: Toán Học 3D, Shader GLSL & Đồ Họa Thủ Tục / 3D Math, GLSL & Procedural Shading
- **Lập trình Custom GLSL thuần túy**: Tự viết 6 cặp Vertex/Fragment shader tối ưu băng thông GPU:
  - Tính khoảng cách lục giác SDF (`hexEdge`), sóng xung kích Gaussian và hiệu ứng viền Fresnel mà không cần bản đồ họa ảnh lớn.
  - Thực thi mặt cắt kiến trúc bằng phép chiếu mặt phẳng `dot(vWorldPos, uClipPlane.xyz) + uClipPlane.w` + `gl_FrontFacing` cho nắp poche, tránh hoàn toàn chi phí biên dịch lại shader toàn cục của `renderer.clippingPlanes`.
- **Tổng hợp vật liệu PBR & PMREM IBL không phụ thuộc tài sản tĩnh**: Dùng Periodic Value Noise + Fractal Brownian Motion (FBM) để sinh 7 bộ texture PBR (`map`, `normalMap`, `roughnessMap`, `metalnessMap`, `emissiveMap`) trực tiếp trong bộ nhớ, kèm hệ chiếu sáng môi trường `PMREMGenerator.fromScene()` cho 2 ngữ cảnh ánh sáng (`NORAD` / `Flood`).
- **Hoạt hình khớp nối & Động học giảm chấn**: Xây dựng nhân vật 3D có hệ khớp phân cấp (`torso -> head / leftArm / rightArm`) và cặp tháp pháo tính góc bám mục tiêu theo lượng giác cầu (`atan2`) với chuyển động giảm chấn độc lập tần số quét `1 - exp(-speed * dt)`.

### Trụ Cột 3: Kỹ Nghệ Hiệu Năng Trình Duyệt & Quản Lý Tài Nguyên / Performance & Memory Engineering
- **Điều độ khung hình thích ứng phần cứng (Adaptive Hardware & Software Pacing)**: Phân biệt chính xác GPU thực và bộ dựng mềm SwiftShader, kết hợp `WebGL2 fenceSync` để ngăn tràn hàng đợi lệnh vẽ, đồng thời tự động hạ cấp DPR/shadow nếu GPU tích hợp gặp chuỗi khung hình chậm.
- **Kỷ luật Zero-GC & Zero-Leak**: Tái sử dụng toàn bộ đối tượng toán học qua `StageScratchPool`, tách hoạt cảnh Living World khỏi vòng đời React (`500ms` state director thay vì `rAF setState`), và dọn sạch toàn bộ VRAM (geometries, materials, PBR textures, WebGLSync, observers, listeners) khi unmount.
- **Tối ưu Tải Ban Đầu (Critical Rendering Path)**: Chia nhỏ bundle bằng Rollup `manualChunks` có chuẩn hóa dấu phân tách đường dẫn Windows (`\` -> `/`), trì hoãn tải `workbench-deep` sau lượt vẽ đầu tiên (`rAF + 140ms`), và tải lười `ProjectDocsDrawer` chỉ khi người dùng mở tài liệu.

### Trụ Cột 4: Kỹ Nghệ Bảo Mật Ứng Dụng, Kiểm Thử Tự Động & CI/CD / AppSec, Testing & CI/CD Rigor
- **Zero-SAST & Pure JSX Rendering**: Thiết kế trình hiển thị Markdown ngay trong ứng dụng (`ProjectDocsDrawer.tsx`) bằng bộ phân tích cú pháp thuần React JSX (hỗ trợ tiêu đề, bảng, danh sách, code block, blockquote, liên kết an toàn) mà không cần `dangerouslySetInnerHTML` hay thư viện phân tích HTML bên ngoài — giữ vững OWASP Strict CSP và 0 cảnh báo SAST.
- **Phòng tuyến Kiểm Thử Đa Tầng (Defense-in-Depth Test Suite)**:
  - **Unit & Domain Logic**: 103 test Python + 109+ test TypeScript bao phủ toàn bộ 5 cổng tường lửa, MCP pinning, HITL TOCTOU, Canary DLP, Policy Sandbox, SQL AST, Token Circuit Breaker và Activity Director.
  - **Guardrail Meta-Tests**: Test tự động khóa cứng các quy chuẩn phi chức năng — CSP meta, Zero-SAST, Zero-Emoji, Zero-`backdrop-blur`, 100% song ngữ EN/VI, Zero-`PointLight`, Rule 12 anti-scroll-trap, và tính toàn vẹn của 4 tệp tài liệu kỹ thuật.
  - **CI/CD & Visual QA**: Quy trình `.github/workflows/ci-and-deploy.yml` chạy song song `pytest` (Python 3.12) và `Vitest + Vite Build` (Node 22) trước khi triển khai GitHub Pages, kết hợp kiểm định trực quan Playwright trên cả `1440x900` và `390x844`.
