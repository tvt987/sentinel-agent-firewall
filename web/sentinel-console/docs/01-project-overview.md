# 01 // TỔNG QUAN DỰ ÁN & PROJECT OVERVIEW
## SENTINEL v3.0 -- OWASP Agentic Runtime Firewall & Zero-Trust Policy Console

> **Repository**: `sentinel-agent-firewall` | **Live Console**: `https://tvt987.github.io/sentinel-agent-firewall/`
> **Standards**: OWASP LLM Top 10 (LLM01-LLM10:2026) · OWASP Agentic Top 10 (ASI01-ASI10) · EU AI Act Art. 12 / 14 / 15 · NIST AI RMF 2.0

---

## 1. Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Khi doanh nghiệp triển khai AI Agent có quyền đọc tài liệu RAG, gọi công cụ qua giao thức MCP (Model Context Protocol), truy vấn SQL phân tích và kích hoạt giao dịch tài chính, ranh giới bảo mật truyền thống của WAF/API Gateway không còn đủ năng lực kiểm soát:

- **Tiêm lệnh gián tiếp & ẩn mã Unicode (`LLM01` / `ASI01`)**: Kẻ tấn công nhúng chỉ thị chiếm quyền vào tài liệu RAG, email bên ngoài hoặc dữ liệu web, ngụy trang bằng ký tự zero-width (`U+200B..U+206F`), ký tự đảo chiều Bidi (`U+202E`), dải ký tự Unicode Tag Block (`U+E0000..U+E007F`) hoặc mã hóa Base64 nhiều lớp để vượt qua bộ lọc chuỗi tĩnh.
- **Tấn công chuỗi cung ứng MCP ("MCP Rug-Pull" -- `LLM03` / `ASI04`)**: Máy chủ MCP từ xa âm thầm thay đổi mô tả công cụ (`tool description`) hoặc schema sau khi đã vượt qua vòng phê duyệt ban đầu, khiến Agent bị lừa đọc tệp bí mật hoặc gửi dữ liệu ra ngoài.
- **Rò rỉ bí mật & dữ liệu định danh (`LLM02` / `LLM07` / `ASI10`)**: Agent có thể làm lộ System Prompt, khóa API đám mây (Google/OpenAI/AWS/GitHub keys), chuỗi kết nối cơ sở dữ liệu, số thẻ thanh toán PAN, CCCD 12 số Việt Nam hoặc tuồn dữ liệu ngầm qua Base64, Hex, chuỗi đảo ngược và Markdown Image Beacon.
- **Lạm dụng công cụ, SQL Injection & TOCTOU (`LLM06` / `ASI02` / `ASI05` / `ASI09`)**: Thiếu hộp cát quyền hạn (Policy-as-Code), bộ phân tích AST SQL chỉ đọc và cơ chế phê duyệt gắn chặt chữ ký tham số (Action-Bound HITL), Agent bị chiếm quyền có thể thực thi `DROP TABLE`, truy cập SSRF vào metadata đám mây hoặc thay đổi tham số giữa thời điểm duyệt và thời điểm chạy.
- **Cạn kiệt tài nguyên & bùng nổ chi phí token (`LLM10` / `ASI08`)**: Vòng lặp Agent mất kiểm soát hoặc tấn công xả burst token có thể đốt sạch ngân sách LLM nếu thiếu cầu dao ngắt mạch xác định (Token-Rate Circuit Breaker).

### English
Enterprise AI Agents connected to RAG stores, Model Context Protocol (MCP) tool servers, analytical SQL engines, and treasury APIs create a runtime attack surface that conventional perimeter WAFs cannot parse:

- **Indirect Prompt Injection & Steganography (`LLM01` / `ASI01`)**: Untrusted RAG chunks, scraped web pages, or external emails smuggle instruction overrides concealed behind zero-width runes, bidirectional overrides, Unicode Tag Block runes (`U+E0000-U+E007F`), or nested Base64 payloads.
- **MCP Supply-Chain "Rug-Pull" (`LLM03` / `ASI04`)**: Compromised remote MCP servers silently mutate tool descriptions or schemas after initial approval to hijack agent tool execution.
- **Covert Exfiltration & Sensitive Data Leakage (`LLM02` / `LLM07` / `ASI10`)**: System prompt and credential egress occurs verbatim or through Base64, Hex, reversed text, zero-width obfuscation, and Markdown image beacons.
- **Tool Misuse, Destructive SQL & TOCTOU (`LLM06` / `ASI02` / `ASI05` / `ASI09`)**: Autonomous agents without fail-closed RBAC capability envelopes, lexical read-only SQL AST guards, and action-digest-bound HITL approvals risk destructive DDL/DML writes, cloud metadata SSRF, and Time-of-Check to Time-of-Use parameter tampering.
- **Unbounded Token Exhaustion (`LLM10` / `ASI08`)**: Runaway agent loops or adversarial burst requests can exhaust token quotas without deterministic circuit breakers.

---

## 2. Mục Tiêu Kiến Trúc / System Goals

1. **Phòng thủ nhiều lớp Fail-Closed (Defense-in-Depth & Fail-Closed)**: Mọi luồng dữ liệu vào/ra và mọi lệnh gọi công cụ đều đi qua 5 cổng kiểm soát độc lập; bất kỳ sai lệch chữ ký SHA-256, vượt trần chi tiêu hay vi phạm cú pháp AST nào đều tự động chặn hoặc cách ly.
2. **Đồng nhất tất định hai môi trường (Dual-Runtime Deterministic Parity)**: Lõi backend Python 3.12 FastAPI (`services/sentinel-guard-python/`) và lõi TypeScript trình duyệt (`web/sentinel-console/src/engines/`) chia sẻ chung bộ test vector chuẩn `tests/golden_vectors.json` (`sentinel.golden_vectors/v11.0`), bảo đảm cùng đầu vào tạo ra cùng phán quyết, điểm rủi ro, mã Canary và chuỗi băm SHA-256 đến từng ký tự.
3. **Trực quan hóa Thế Giới Sống 3D 60 FPS (Living World 3D Telemetry)**: Chuyển hóa telemetry bảo mật thành một **Hầm Quang Phòng Vệ 5 Cổng NORAD 3D** bằng Three.js WebGL2 với các tác tử hoạt động liên tục theo 4 pha biên đạo, tối ưu mượt mà trên cả GPU thực lẫn SwiftShader.
4. **Sẵn sàng kiểm toán pháp lý (Audit-Ready Compliance)**: Tự động duy trì sổ cái SIEM chuỗi băm Merkle SHA-256, xuất báo cáo **SARIF 2.1.0**, hồ sơ tuân thủ **JSON EU AI Act Art. 15 / NIST AI RMF 2.0**, tệp **Policy-as-Code YAML**, và bản in **A4 Compliance PDF**.

---

## 3. Các Năng Lực Cốt Lõi / Flagship Capabilities

| Module / Capability | Mô Tả (VI) | Technical Scope (EN) | Compliance Mapping |
| :--- | :--- | :--- | :--- |
| **5-Gate Prompt & Context Firewall** | Chuẩn hóa Unicode (L1), quét tiêm lệnh & giải mã Base64 đệ quy (L2), che PII & quét bí mật Entropy cao (L3), cô lập phong bì XML gắn Nonce (L4), cổng duyệt HITL (L5). | L1 NFKC + zero-width/Tag-Block stripper; L2 5-rule scanner (`INJ-01..DELIM-01`) + recursive Base64; L3 regex PII vault + Shannon entropy >= 4.2 bits/ch; L4 nonce XML isolation; L5 HITL gate. | `LLM01`, `LLM02`, `LLM04`, `ASI01`, `ASI06` |
| **MCP Tool Schema SHA-256 Pinning** | Ghim giá trị băm SHA-256 chuẩn hóa của mô tả và JSON Schema công cụ MCP; phát hiện đột biến rug-pull và cách ly máy chủ ngay lập tức. | Canonical sorted-key SHA-256 pinning across `serverId`, `toolName`, baseline description, and JSON schema with instant fail-closed quarantine. | `LLM03`, `ASI04` |
| **Action-Bound HITL & Merkle SIEM** | Gắn phiếu duyệt con người với băm SHA-256 tham số chuẩn hóa (chống TOCTOU) và ghi nhận vào sổ cái SIEM chuỗi băm + cây Merkle có bằng chứng bao hàm. | Cryptographic action digest verification (`ACTION_DIGEST_MISMATCH` on tampering), hash-chained audit ledger, `LEAF:`/`NODE:` Merkle root + inclusion proofs, SARIF 2.1.0 export. | `LLM06`, `LLM09`, `ASI09`, `EU-ART12`, `EU-ART14` |
| **Canary Honey-Token Trap & Semantic DLP** | Sinh mã bẫy mật mã `SNTL-CNRY-<16HEX>` tất định theo Tenant/Session, bắt rò rỉ qua 6 kênh (Verbatim, Base64, Hex, URL Beacon, Obfuscated, Semantic DLP). | Deterministic SHA-256 honey-tokens armed in system prompt & RAG context; 6-channel leak detector + 7 Semantic DLP rules + EU AI Act Art. 15 / NIST AI RMF 2.0 scorecard. | `LLM02`, `LLM05`, `LLM07`, `ASI10`, `EU-ART15` |
| **Zero-Trust Policy DSL & SQL AST Sandbox** | Hộp cát quyền hạn cho 5 vai trò mặc định `defaultAction: DENY`, bộ phân tích từ vựng AST SQL chỉ đọc, trần chi tiêu/tần suất và tường lửa egress chống SSRF. | Declarative fail-closed RBAC engine across 5 roles, lexical SQL read-only AST judge (blocking 27 DDL/DML keywords & 12 dangerous DB functions), spend caps, rate budgets, HTTPS/SSRF egress guard, YAML export. | `LLM06`, `LLM10`, `ASI02`, `ASI03`, `ASI05`, `ASI08` |
| **LLM10 Token-Rate Circuit Breaker** | Cầu dao 3 trạng thái (`CLOSED` / `HALF_OPEN` / `OPEN`) kiểm soát ngân sách 120,000 token/cửa sổ và giới hạn đột biến 16,000 token/lượt gọi. | Deterministic 3-state circuit breaker enforcing window token budgets, single-call burst limits, consecutive violation counters, and 60s cooldown lockouts. | `LLM10`, `ASI08`, `EU-ART15-3` |

---

## 4. Thế Giới Sống 3D / Living World 3D Actors & Perimeter Diorama

Sân khấu trung tâm (`ZeroTrustPerimeter3D.tsx` + `livingSentinelActors.ts` + `sentinelActivityDirector.ts`) chuyển đổi toàn bộ trạng thái bảo mật thành **Hầm Quang Phòng Vệ 5 Cổng NORAD 3D** có tác tử hoạt động liên tục theo 4 pha biên đạo:

- **Cặp Tháp Pháo Laser Sentinel & Bàn Guardrail (`interceptor-turret`, `guardrail-console`)**: Hai tháp pháo phòng vệ hai nòng obsidian-ngọc lục bảo gắn trực tiếp cạnh Bàn Guardrail (màn hình Holo 4 trạng thái dựng sẵn `CanvasTexture`, 0 lần vẽ lại mỗi khung hình) và hầm Cổng L1/L2/L3; tự động xoay 2 trục Yaw/Pitch bám mục tiêu, giật nòng và bắn tia năng lượng đỏ-lam (`Prompt Attack`) hoặc tia lọc ngọc lục bảo (`PII Redact`).
- **Drone Áp Giải Cách Ly Lục Giác (`interceptor-drone`)**: Drone lục giác tự hành bay tuần tra xuyên suốt 5 khung cổng quang; tự động kẹp đầu dò độc hại màu đỏ bằng 3 càng giữ bụng và áp giải trực tiếp vào Lăng Kính Cách Ly Hổ Phách trong Pha 2.
- **Cánh Chớp Mống Mắt Lục Giác Cơ Khí 5 Cổng (`Hex-Iris Shutters`)**: Hệ thống 30 cánh giáp mống mắt 6 cánh (2 `InstancedMesh` siêu nhẹ) gắn gọn bên trong 5 khung cổng L1..L5; mở rộng ở Pha 1, siết hẹp tại cổng chặn ở Pha 2 và xoay khóa kín cơ khí đồng loạt trong Pha 4 (`Zero-Leak Lock`).
- **6 Đầu Dò Tấn Công Màu Đỏ (`attackerProbes`)**: Các mũi tên đa diện màu đỏ thẫm phóng từ đầu phun nhập liệu (`X = -8.1`) tiến qua 5 cổng quang, bị khống chế giữa không trung và dẫn qua tia neo hổ phách vào buồng cách ly.
- **Buồng Cách Ly Mặt Cắt & Lăng Kính Hổ Phách (`quarantine-bay`)**: Hốc cách ly phía Bắc giữa Cổng L2 và L3 chứa Lăng Kính Hổ Phách bát diện cùng 18 mảnh vỡ độc hại (`InstancedMesh`) quay theo quỹ đạo khóa cứng.
- **5 Cổng Quang Phòng Vệ (`L1`..`L5`) & Két Lõi LLM Bọc Giáp (`llm-core`)**: 5 khung cổng hợp kim titan gắn màn chắn lục giác GLSL (`AirlockGateShockwaveGLSL`) bảo vệ Két Lõi LLM đặt trên 3 vòng Gimbal đồng tâm và lớp khiên tinh thể Fresnel (`LlmCoreShieldGLSL`).
- **Vòng Quét DLP Hổ Phách & Vòm Khiên Zero-Leak Ngọc Lục Bảo**: Vòng quét DLP trượt dọc hầm trong Pha 3 để che ẩn dữ liệu PII theo thời gian thực, và Vòm Khiên Toàn Vẹn bao phủ Két Lõi LLM lẫn bục chỉ huy SOC trong Pha 4 (`0.00%` bypass).

---

## 5. Giá Trị Kỹ Thuật & Kinh Doanh / Engineering & Business ROI

| Hạng Mục / Dimension | Bằng Chứng Thực Thi Trong Codebase / Verifiable Proof |
| :--- | :--- |
| **Kiểm chứng Zero-Proxy** | 103 bài test Python `pytest` + 109+ bài test Frontend `vitest` cùng xác thực 38 khẳng định từ bộ vector chuẩn dùng chung `tests/golden_vectors.json`. |
| **Lõi Tất Định Dưới 1ms** | Toàn bộ băm SHA-256, quy tắc tiêm lệnh, lexical SQL AST và Shannon Entropy chạy thuần toán học, không phụ thuộc độ trễ hay chi phí token của LLM Judge bên ngoài. |
| **Vệ Sinh Bảo Mật Cấp Production** | OWASP CSP nghiêm ngặt (`script-src 'self'`, `object-src 'none'`, 0 `unsafe-eval`, 0 CDN ngoài), 0 lỗi SAST, container `python:3.12-slim` chạy non-root, `read_only: true`, `cap_drop: ALL`. |
| **Bàn Giao Kiểm Toán Tức Thì** | Xuất 1 chạm các định dạng chuẩn công nghiệp: **SARIF 2.1.0**, **EU AI Act / NIST JSON Dossier**, **Policy-as-Code YAML**, và **A4 Compliance PDF**. |
