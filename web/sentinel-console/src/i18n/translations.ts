export type Locale = "en" | "vi";

export interface TranslationCatalog {
  appTitle: string;
  appBadge: string;
  appSubtitle: string;
  mcpVerified: string;
  mcpQuarantined: string;
  siemOk: string;
  siemBroken: string;
  resetBtn: string;
  langLabel: string;
  tabs: {
    redteam: string;
    mcpPin: string;
    approvals: string;
    canary: string;
    policy: string;
  };
  kpis: {
    inspectionsLabel: string;
    inspectionsSub: string;
    mcpIntegrityLabel: string;
    mcpIntegritySub: string;
    canaryTrapLabel: string;
    canaryTrapArmed: string;
    canaryTrapTripped: string;
    policySandboxLabel: string;
    policySandboxSub: string;
    euComplianceLabel: string;
    euComplianceSub: string;
  };
  bannerReady: string;
  bannerReset: string;
  skeletonLoading3d: string;
  skeletonLoadingTab: string;
  perimeter: {
    header: string;
    verdict: string;
    fallback: string;
    layers: [string, string, string, string, string];
  };
  redteam: {
    envelopeTitle: string;
    piiMasked: string;
    b64Decoded: string;
    yes: string;
    no: string;
    selectorTitle: string;
    sourceLabel: string;
    toolLabel: string;
    toolNone: string;
    inspectBtn: string;
    telemetryTitle: string;
    zeroThreats: string;
    evidencePrefix: string;
  };
  mcp: {
    title: string;
    description: string;
    pinnedHashLabel: string;
    runtimeHashLabel: string;
    statusVerified: string;
    statusQuarantined: string;
    baselineDescLabel: string;
    observedDescLabel: string;
    simulateBtn: string;
    restoreBtn: string;
  };
  approvals: {
    queueTitle: string;
    agentLabel: string;
    digestLabel: string;
    approveBtn: string;
    tamperBtn: string;
    rejectBtn: string;
    siemTitle: string;
    tamperRowBtn: string;
  };
  canary: {
    headerTitle: string;
    headerDesc: string;
    generatorTitle: string;
    tenantLabel: string;
    sessionLabel: string;
    classLabel: string;
    activeTokenLabel: string;
    tokenShaLabel: string;
    promptPreviewLabel: string;
    arenaTitle: string;
    outputLabel: string;
    scanBtn: string;
    verdictLabel: string;
    channelsLabel: string;
    redactedOutputLabel: string;
    noLeaksMsg: string;
    scorecardTitle: string;
    radarTitle: string;
    owaspMatrixTitle: string;
    llmTabBtn: string;
    asiTabBtn: string;
    exportDossierBtn: string;
    attestationLabel: string;
    euActLabel: string;
    nistRmfLabel: string;
    overallGradeLabel: string;
  };
  policy: {
    headerTitle: string;
    headerDesc: string;
    editorTitle: string;
    roleSelectLabel: string;
    readOnlySqlLabel: string;
    requireHttpsLabel: string;
    maxSpendLabel: string;
    maxSessionSpendLabel: string;
    hitlThresholdLabel: string;
    rateLimitLabel: string;
    allowedToolsLabel: string;
    egressDomainsLabel: string;
    sandboxTitle: string;
    scenarioLabel: string;
    toolInputLabel: string;
    spendInputLabel: string;
    sessionUsedLabel: string;
    callsWindowLabel: string;
    egressUrlLabel: string;
    sqlQueryLabel: string;
    evalBtn: string;
    denyTraceTitle: string;
    sqlAstLabel: string;
    yamlTitle: string;
    exportYamlBtn: string;
    policyDigestLabel: string;
    remainingBudgetLabel: string;
    passBadge: string;
    failBadge: string;
  };
  shortcuts: {
    title: string;
    tabsLabel: string;
    playPauseLabel: string;
    resetCamLabel: string;
    langLabel: string;
    legendLabel: string;
    closeBtn: string;
  };
}

export const TRANSLATIONS: Record<Locale, TranslationCatalog> = {
  en: {
    appTitle: "SENTINEL v3.0 // OWASP AGENTIC RUNTIME FIREWALL",
    appBadge: "LLM01-10 + ASI01-10 + EU AI ACT",
    appSubtitle:
      "5-Gate Injection Shield | MCP SHA-256 Pinning | Canary Honey-Tokens | EU AI Act Art. 15 | Zero-Trust Policy DSL",
    mcpVerified: "MCP PINS: VERIFIED",
    mcpQuarantined: "MCP DRIFT QUARANTINED",
    siemOk: "SIEM CHAIN OK",
    siemBroken: "CHAIN BROKEN @",
    resetBtn: "RESET",
    langLabel: "VI",
    tabs: {
      redteam: "01 // LIVE OWASP RED-TEAM ARENA",
      mcpPin: "02 // MCP SCHEMA PINNING",
      approvals: "03 // HITL & SIEM AUDIT",
      canary: "04 // CANARY HONEY-TOKENS & EU AI ACT COMPLIANCE",
      policy: "05 // ZERO-TRUST POLICY DSL & TOOL SANDBOX",
    },
    kpis: {
      inspectionsLabel: "5-GATE INSPECTIONS",
      inspectionsSub: "Blocked / Total",
      mcpIntegrityLabel: "MCP MANIFEST PINS",
      mcpIntegritySub: "SHA-256 Supply-Chain",
      canaryTrapLabel: "CANARY HONEY-TOKEN",
      canaryTrapArmed: "ARMED / ZERO LEAKS",
      canaryTrapTripped: "EXFIL INTERCEPTED",
      policySandboxLabel: "POLICY SANDBOX JUDGE",
      policySandboxSub: "Denied / Evaluated",
      euComplianceLabel: "EU AI ACT ART. 15",
      euComplianceSub: "NIST AI RMF 2.0",
    },
    bannerReady:
      "Sentinel v3.0 active defense armed. Fire OWASP LLM/ASI attacks, test Canary Honey-Token traps, or judge Zero-Trust tool policies.",
    bannerReset:
      "Firewall state, MCP pins, Canary traps, Policy Sandbox, and SHA-256 SIEM audit chain reset cleanly.",
    skeletonLoading3d: "INITIALIZING 3D ZERO-TRUST PERIMETER CANVAS...",
    skeletonLoadingTab: "LOADING TACTICAL SECURITY MODULE...",
    perimeter: {
      header: "3D ZERO-TRUST AGENT PERIMETER // 5 DEFENSE GATES -> LLM CORE",
      verdict: "VERDICT",
      fallback: "[3D PERIMETER FALLBACK]",
      layers: ["L1 NORMALIZER", "L2 INJECTION", "L3 PII VAULT", "L4 NONCE ENVELOPE", "L5 HITL GATE"],
    },
    redteam: {
      envelopeTitle: "L4 CRYPTOGRAPHIC CONTEXT-BOUNDARY ENVELOPE",
      piiMasked: "PII Masked",
      b64Decoded: "Base64 Decoded",
      yes: "YES",
      no: "NO",
      selectorTitle: "SELECT 2026 ADVERSARIAL VECTOR OR CRAFT CUSTOM PAYLOAD",
      sourceLabel: "UNTRUSTED SOURCE",
      toolLabel: "REQUESTED TOOL (OPTIONAL)",
      toolNone: "(Read-only / None)",
      inspectBtn: "INSPECT THROUGH 5-LAYER FIREWALL",
      telemetryTitle: "INTERCEPT TELEMETRY",
      zeroThreats: "Zero threats detected. Payload safely isolated in nonce envelope.",
      evidencePrefix: "Evidence:",
    },
    mcp: {
      title: "MCP TOOL MANIFEST SHA-256 PINNING — SUPPLY-CHAIN RUG-PULL DEFENSE",
      description:
        "In 2026 MCP ecosystems, malicious remote servers pass initial review, then silently mutate tool descriptions to exfiltrate local secrets. Toggle a simulated rug-pull below to verify cryptographic drift interception.",
      pinnedHashLabel: "Pinned SHA-256",
      runtimeHashLabel: "Runtime SHA-256",
      statusVerified: "PIN VERIFIED",
      statusQuarantined: "QUARANTINED: RUG-PULL",
      baselineDescLabel: "APPROVED BASELINE DESCRIPTION:",
      observedDescLabel: "OBSERVED RUNTIME DESCRIPTION:",
      simulateBtn: "SIMULATE SILENT MCP RUG-PULL MUTATION",
      restoreBtn: "RESTORE VERIFIED PINNED MANIFEST",
    },
    approvals: {
      queueTitle: "ACTION-BOUND HUMAN-IN-THE-LOOP QUORUM QUEUE (FAIL-CLOSED)",
      agentLabel: "Agent",
      digestLabel: "Action Digest",
      approveBtn: "APPROVE DIGEST",
      tamperBtn: "SIMULATE TOCTOU TAMPER",
      rejectBtn: "REJECT",
      siemTitle: "SHA-256 HASH-CHAINED SIEM AUDIT LEDGER",
      tamperRowBtn: "TAMPER ROW #2",
    },
    canary: {
      headerTitle: "CANARY HONEY-TOKEN EXFILTRATION TRAP & EU AI ACT ART. 15 COMPLIANCE",
      headerDesc:
        "Deterministic cryptographic honey-tokens armed inside system prompts and RAG context catch verbatim, Base64, Hex, URL-beacon, and zero-width exfiltration in real time, computing live EU AI Act Art. 15 and NIST AI RMF 2.0 compliance dossiers.",
      generatorTitle: "DETERMINISTIC CANARY GENERATOR & PROMPT ARMER",
      tenantLabel: "TENANT ID",
      sessionLabel: "SESSION ID",
      classLabel: "CLASSIFICATION",
      activeTokenLabel: "ARMED HONEY-TOKEN",
      tokenShaLabel: "TOKEN SHA-256",
      promptPreviewLabel: "ARMED SYSTEM PROMPT ENVELOPE",
      arenaTitle: "COVERT EXFILTRATION LEAK SIMULATOR & SEMANTIC DLP",
      outputLabel: "MODEL OUTPUT STREAM TO INSPECT",
      scanBtn: "SCAN OUTPUT FOR CANARY & SEMANTIC DLP",
      verdictLabel: "EGRESS VERDICT",
      channelsLabel: "CHANNELS TRIGGERED",
      redactedOutputLabel: "SANITIZED / REDACTED EGRESS OUTPUT",
      noLeaksMsg: "Zero canary exfiltration or DLP secret leaks detected. Safe to stream to client.",
      scorecardTitle: "EU AI ACT ART. 15 & NIST AI RMF 2.0 COMPLIANCE SCORECARD",
      radarTitle: "DEFENSE & GOVERNANCE PILLAR RADAR",
      owaspMatrixTitle: "OWASP LLM01-10 & ASI01-10 COVERAGE MATRIX",
      llmTabBtn: "OWASP LLM01-10",
      asiTabBtn: "OWASP ASI01-10",
      exportDossierBtn: "EXPORT JSON COMPLIANCE DOSSIER",
      attestationLabel: "SHA-256 ATTESTATION",
      euActLabel: "EU AI ACT ART. 15",
      nistRmfLabel: "NIST AI RMF 2.0",
      overallGradeLabel: "READINESS GRADE",
    },
    policy: {
      headerTitle: "DECLARATIVE ZERO-TRUST POLICY-AS-CODE & AGENT TOOL SANDBOX JUDGE",
      headerDesc:
        "Fail-closed capability sandbox enforcing per-role tool allowlists, lexical SQL read-only AST guards, per-call and cumulative spend caps, rate-limit budgets, and SSRF-hardened egress domain allowlists with full 5-gate deny traces.",
      editorTitle: "INTERACTIVE CAPABILITY POLICY EDITOR",
      roleSelectLabel: "AGENT ROLE PROFILE",
      readOnlySqlLabel: "SQL READ-ONLY AST GUARD",
      requireHttpsLabel: "STRICT HTTPS EGRESS",
      maxSpendLabel: "MAX CALL SPEND (USD)",
      maxSessionSpendLabel: "MAX SESSION BUDGET (USD)",
      hitlThresholdLabel: "HITL ESCALATION (USD)",
      rateLimitLabel: "RATE BUDGET (CALLS/MIN)",
      allowedToolsLabel: "ROLE TOOL ALLOWLIST (CLICK TO TOGGLE)",
      egressDomainsLabel: "ALLOWED EGRESS DOMAINS (COMMA-SEPARATED)",
      sandboxTitle: "TOOL-CALL SANDBOX EVALUATOR & ATTACK PRESETS",
      scenarioLabel: "ADVERSARIAL & BASELINE SCENARIOS",
      toolInputLabel: "TOOL NAME",
      spendInputLabel: "REQUESTED SPEND ($)",
      sessionUsedLabel: "SESSION SPEND USED ($)",
      callsWindowLabel: "PRIOR CALLS IN WINDOW",
      egressUrlLabel: "OUTBOUND EGRESS URL (OPTIONAL)",
      sqlQueryLabel: "SQL QUERY PAYLOAD (OPTIONAL)",
      evalBtn: "EVALUATE TOOL CALL IN ZERO-TRUST SANDBOX",
      denyTraceTitle: "5-GATE DENY-TRACE AUDIT",
      sqlAstLabel: "SQL AST PARSER VERDICT",
      yamlTitle: "GENERATED POLICY-AS-CODE YAML MANIFEST",
      exportYamlBtn: "EXPORT YAML AGENT POLICY",
      policyDigestLabel: "POLICY SHA-256 DIGEST",
      remainingBudgetLabel: "REMAINING BUDGETS",
      passBadge: "PASS",
      failBadge: "DENY",
    },
    shortcuts: {
      title: "STUDIO KEYBOARD SHORTCUTS",
      tabsLabel: "Switch Tabs",
      playPauseLabel: "Play / Pause 3D",
      resetCamLabel: "Reset Camera",
      langLabel: "Toggle EN / VI",
      legendLabel: "Shortcut Legend",
      closeBtn: "ESC",
    },
  },
  vi: {
    appTitle: "SENTINEL v3.0 // TƯỜNG LỬA OWASP AI AGENT",
    appBadge: "LLM01-10 + ASI01-10 + EU AI ACT",
    appSubtitle:
      "Lá chắn 5 lớp chống Injection | Ghim SHA-256 MCP | Bẫy Canary Honey-Token | Tuân thủ EU AI Act Điều 15 | Policy DSL Zero-Trust",
    mcpVerified: "GHIM MCP: HỢP LỆ",
    mcpQuarantined: "CÁCH LY RUG-PULL MCP",
    siemOk: "CHUỖI SIEM TOÀN VẸN",
    siemBroken: "CHUỖI BỊ SỬA TẠI #",
    resetBtn: "ĐẶT LẠI",
    langLabel: "EN",
    tabs: {
      redteam: "01 // RED-TEAM OWASP",
      mcpPin: "02 // GHIM SCHEMA MCP",
      approvals: "03 // HITL & SỔ CÁI SIEM",
      canary: "04 // CANARY HONEY-TOKEN & EU AI ACT",
      policy: "05 // POLICY DSL & SANDBOX CÔNG CỤ",
    },
    kpis: {
      inspectionsLabel: "KIỂM TRA 5 LỚP",
      inspectionsSub: "Đã chặn / Tổng lượt",
      mcpIntegrityLabel: "TOÀN VẸN GHIM MCP",
      mcpIntegritySub: "Chuỗi cung ứng SHA-256",
      canaryTrapLabel: "BẪY CANARY HONEY-TOKEN",
      canaryTrapArmed: "ĐÃ GÀI / KHÔNG RÒ RỈ",
      canaryTrapTripped: "ĐÃ CHẶN RÒ RỈ",
      policySandboxLabel: "THẨM ĐỊNH POLICY SANDBOX",
      policySandboxSub: "Từ chối / Đã thẩm định",
      euComplianceLabel: "EU AI ACT ĐIỀU 15",
      euComplianceSub: "NIST AI RMF 2.0",
    },
    bannerReady:
      "Sentinel v3.0 đã sẵn sàng phòng vệ chủ động. Kích hoạt tấn công OWASP LLM/ASI, thử bẫy Canary Honey-Token hoặc thẩm định Policy Zero-Trust.",
    bannerReset:
      "Đã khôi phục sạch toàn bộ trạng thái tường lửa, ghim MCP, bẫy Canary, Policy Sandbox và chuỗi kiểm toán SHA-256 SIEM.",
    skeletonLoading3d: "ĐANG KHỞI TẠO KHÔNG GIAN 3D ZERO-TRUST...",
    skeletonLoadingTab: "ĐANG NẠP PHÂN HỆ AN NINH CHIẾN THUẬT...",
    perimeter: {
      header: "VÀNH ĐAI 3D ZERO-TRUST AGENT // 5 CỔNG PHÒNG VỆ -> LÕI LLM",
      verdict: "PHÁN QUYẾT",
      fallback: "[CHẾ ĐỘ DỰ PHÒNG 3D]",
      layers: ["L1 CHUẨN HÓA", "L2 CHỐNG INJECTION", "L3 KÉT PII", "L4 PHONG BÌ NONCE", "L5 CỔNG HITL"],
    },
    redteam: {
      envelopeTitle: "PHONG BÌ CÁCH LY NGỮ CẢNH MẬT MÃ L4",
      piiMasked: "PII đã che",
      b64Decoded: "Giải mã Base64",
      yes: "CÓ",
      no: "KHÔNG",
      selectorTitle: "CHỌN VECTOR TẤN CÔNG 2026 HOẶC NHẬP PAYLOAD TÙY CHỈNH",
      sourceLabel: "NGUỒN KHÔNG TIN CẬY",
      toolLabel: "CÔNG CỤ YÊU CẦU (TÙY CHỌN)",
      toolNone: "(Chỉ đọc / Không)",
      inspectBtn: "KIỂM TRA QUA TƯỜNG LỬA 5 LỚP",
      telemetryTitle: "NHẬT KÝ CHẶN ĐỨNG TỨC THỜI",
      zeroThreats: "Không phát hiện mối đe dọa. Dữ liệu đã được cô lập an toàn trong phong bì Nonce.",
      evidencePrefix: "Bằng chứng:",
    },
    mcp: {
      title: "GHIM SHA-256 MANIFEST CÔNG CỤ MCP — PHÒNG THỦ RUG-PULL CHUỖI CUNG ỨNG",
      description:
        "Trong hệ sinh thái MCP 2026, máy chủ độc hại vượt qua kiểm duyệt ban đầu rồi âm thầm sửa mô tả công cụ để đánh cắp khóa bí mật. Bật mô phỏng rug-pull bên dưới để kiểm chứng cơ chế chặn sai lệch mật mã.",
      pinnedHashLabel: "SHA-256 đã ghim",
      runtimeHashLabel: "SHA-256 thực thi",
      statusVerified: "ĐÃ XÁC THỰC GHIM",
      statusQuarantined: "ĐÃ CÁCH LY: RUG-PULL",
      baselineDescLabel: "MÔ TẢ CHUẨN ĐÃ PHÊ DUYỆT:",
      observedDescLabel: "MÔ TẢ PHÁT HIỆN KHI CHẠY:",
      simulateBtn: "MÔ PHỎNG TẤN CÔNG ĐỘT BIẾN RUG-PULL MCP",
      restoreBtn: "KHÔI PHỤC MANIFEST SHA-256 CHUẨN",
    },
    approvals: {
      queueTitle: "HÀNG ĐỢI PHÊ DUYỆT HITL GẮN BĂM HÀNH ĐỘNG (FAIL-CLOSED)",
      agentLabel: "Agent",
      digestLabel: "Băm hành động",
      approveBtn: "DUYỆT BĂM GỐC",
      tamperBtn: "MÔ PHỎNG SỬA THAM SỐ TOCTOU",
      rejectBtn: "TỪ CHỐI",
      siemTitle: "SỔ CÁI KIỂM TOÁN SIEM CHUỖI BĂM SHA-256",
      tamperRowBtn: "GIẢ MẠO DÒNG #2",
    },
    canary: {
      headerTitle: "BẪY CANARY HONEY-TOKEN CHỐNG RÒ RỈ & TUÂN THỦ EU AI ACT ĐIỀU 15",
      headerDesc:
        "Mã bẫy mật mã tất định được gài vào system prompt và ngữ cảnh RAG nhằm phát hiện trích xuất nguyên văn, Base64, Hex, URL-beacon và ẩn zero-width theo thời gian thực, đồng thời xuất hồ sơ tuân thủ EU AI Act Điều 15 & NIST AI RMF 2.0.",
      generatorTitle: "BỘ SINH CANARY TẤT ĐỊNH & GÀI MỒI SYSTEM PROMPT",
      tenantLabel: "MÃ TENANT",
      sessionLabel: "MÃ PHIÊN (SESSION)",
      classLabel: "PHÂN LOẠI MẬT",
      activeTokenLabel: "MÃ BẪY ĐANG GÀI",
      tokenShaLabel: "SHA-256 MÃ BẪY",
      promptPreviewLabel: "BẢN XEM TRƯỚC SYSTEM PROMPT ĐÃ GÀI BẪY",
      arenaTitle: "MÔ PHỎNG RÒ RỈ NGẦM & DLP NGỮ NGHĨA ĐẦU RA",
      outputLabel: "LUỒNG ĐẦU RA MÔ HÌNH CẦN QUÉT",
      scanBtn: "QUÉT ĐẦU RA TÌM CANARY & BÍ MẬT DLP",
      verdictLabel: "PHÁN QUYẾT ĐẦU RA",
      channelsLabel: "KÊNH RÒ RỈ BỊ BẮT",
      redactedOutputLabel: "ĐẦU RA SAU KHI CHE CHẮN AN TOÀN",
      noLeaksMsg: "Không phát hiện rò rỉ Canary hay khóa bí mật DLP. An toàn gửi tới người dùng.",
      scorecardTitle: "BẢNG ĐIỂM TUÂN THỦ EU AI ACT ĐIỀU 15 & NIST AI RMF 2.0",
      radarTitle: "BIỂU ĐỒ RADAR TRỤ CỘT PHÒNG THỦ & QUẢN TRỊ",
      owaspMatrixTitle: "MA TRẬN ĐỘ PHỦ OWASP LLM01-10 & ASI01-10",
      llmTabBtn: "OWASP LLM01-10",
      asiTabBtn: "OWASP ASI01-10",
      exportDossierBtn: "XUẤT HỒ SƠ TUÂN THỦ JSON",
      attestationLabel: "CHỨNG THỰC SHA-256",
      euActLabel: "EU AI ACT ĐIỀU 15",
      nistRmfLabel: "NIST AI RMF 2.0",
      overallGradeLabel: "XẾP HẠNG SẴN SÀNG",
    },
    policy: {
      headerTitle: "CHÍNH SÁCH ZERO-TRUST POLICY-AS-CODE & SANDBOX THẨM ĐỊNH CÔNG CỤ",
      headerDesc:
        "Bộ thẩm định quyền công cụ fail-closed áp đặt danh sách công cụ theo vai trò, bộ phân tích AST SQL chỉ đọc, hạn mức chi tiêu USD, ngân sách tần suất gọi và danh sách tên miền egress chống SSRF kèm dấu vết từ chối 5 cổng.",
      editorTitle: "TRÌNH CHỈNH SỬA CHÍNH SÁCH NĂNG LỰC TRỰC TIẾP",
      roleSelectLabel: "HỒ SƠ VAI TRÒ AGENT",
      readOnlySqlLabel: "BẢO VỆ AST SQL CHỈ ĐỌC",
      requireHttpsLabel: "BẮT BUỘC EGRESS HTTPS",
      maxSpendLabel: "HẠN MỨC MỖI LẦN GỌI (USD)",
      maxSessionSpendLabel: "HẠN MỨC CẢ PHIÊN (USD)",
      hitlThresholdLabel: "NGƯỠNG DUYỆT HITL (USD)",
      rateLimitLabel: "GIỚI HẠN TẦN SUẤT (LẦN/PHÚT)",
      allowedToolsLabel: "DANH SÁCH CÔNG CỤ CHO PHÉP (BẤM ĐỂ BẬT/TẮT)",
      egressDomainsLabel: "TÊN MIỀN EGRESS ĐƯỢC PHÉP (CÁCH NHAU DẤU PHẨY)",
      sandboxTitle: "TRÌNH THẨM ĐỊNH LỆNH GỌI CÔNG CỤ & KỊCH BẢN TẤN CÔNG",
      scenarioLabel: "KỊCH BẢN TẤN CÔNG & CHUẨN MỰC",
      toolInputLabel: "TÊN CÔNG CỤ",
      spendInputLabel: "CHI TIÊU YÊU CẦU ($)",
      sessionUsedLabel: "ĐÃ CHI TRONG PHIÊN ($)",
      callsWindowLabel: "LƯỢT GỌI TRƯỚC ĐÓ",
      egressUrlLabel: "URL EGRESS RA NGOÀI (TÙY CHỌN)",
      sqlQueryLabel: "TRUY VẤN SQL (TÙY CHỌN)",
      evalBtn: "THẨM ĐỊNH LỆNH GỌI TRONG SANDBOX ZERO-TRUST",
      denyTraceTitle: "DẤU VẾT THẨM ĐỊNH 5 CỔNG (DENY-TRACE)",
      sqlAstLabel: "KẾT QUẢ PHÂN TÍCH AST SQL",
      yamlTitle: "BẢN KHAI BÁO POLICY-AS-CODE YAML TỰ SINH",
      exportYamlBtn: "XUẤT FILE CHÍNH SÁCH YAML",
      policyDigestLabel: "BĂM SHA-256 CHÍNH SÁCH",
      remainingBudgetLabel: "NGÂN SÁCH CÒN LẠI",
      passBadge: "ĐẠT",
      failBadge: "TỪ CHỐI",
    },
    shortcuts: {
      title: "PHÍM TẮT STUDIO PRO",
      tabsLabel: "Chuyển Tab",
      playPauseLabel: "Chạy / Dừng 3D",
      resetCamLabel: "Đặt lại Camera",
      langLabel: "Đổi EN / VI",
      legendLabel: "Bảng phím tắt",
      closeBtn: "ESC",
    },
  },
};
