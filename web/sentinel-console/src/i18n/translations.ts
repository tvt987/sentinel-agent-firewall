export type Locale = "en" | "vi";

export interface TranslationCatalog {
  appTitle: string;
  appBadge: string;
  appSubtitle: string;
  twinModeBadge: string;
  mcpVerified: string;
  mcpQuarantined: string;
  siemOk: string;
  siemBroken: string;
  docsBtn: string;
  resetBtn: string;
  langLabel: string;
  tabs: {
    redteam: string;
    mcpPin: string;
    approvals: string;
    canary: string;
    policy: string;
  };
  rail: {
    postureTitle: string;
    verdictLabel: string;
    riskLabel: string;
    piiLabel: string;
    breakerLabel: string;
    vectorsTitle: string;
    actionsTitle: string;
    injectRugPullBtn: string;
    restoreRugPullBtn: string;
    tripBreakerBtn: string;
    resetBreakerBtn: string;
    openWorkbenchBtn: string;
    findingsTitle: string;
    selectedGateTitle: string;
    allGatesBtn: string;
    presetShortTitles: Record<string, string>;
  };
  workbench: {
    sectionTitle: string;
    sectionSub: string;
    merkleRootLabel: string;
    exportSarifBtn: string;
    printReportBtn: string;
    breakerTitle: string;
    breakerWindowLabel: string;
    breakerReqLabel: string;
    breakerViolationsLabel: string;
    breakerEvalBtn: string;
    breakerStateLabel: string;
    breakerUtilLabel: string;
    owaspStripTitle: string;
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
    camHero: string;
    camGate: string;
    camVault: string;
    camTop: string;
    lightingNorad: string;
    lightingFlood: string;
    lightingNoradBtn: string;
    lightingFloodBtn: string;
    cutawayBtn: string;
    cutawayOn: string;
    clickHint: string;
    zoomHint: string;
    quarantineChamber: string;
    llmCoreVault: string;
    livingDefenseTitle: string;
    autoCycleOn: string;
    autoCycleOff: string;
    guardrailConsoleTitle: string;
    interceptorTurretTitle: string;
    interceptorDroneTitle: string;
    tourBtn: string;
    tourActivePrefix: string;
    tourStopBtn: string;
    tourPrevLabel: string;
    tourNextLabel: string;
    soundOffBtn: string;
    soundOnBtn: string;
    soundAriaLabel: string;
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
    appTitle: "SENTINEL // AGENTIC FIREWALL",
    appBadge: "OWASP LLM + ASI",
    appSubtitle: "5-Gate Optical Airlock · MCP Pinning · Merkle SIEM",
    twinModeBadge: "DETERMINISTIC TWIN",
    mcpVerified: "MCP PINS OK",
    mcpQuarantined: "MCP QUARANTINED",
    siemOk: "MERKLE SIEM OK",
    siemBroken: "SIEM BROKEN @",
    docsBtn: "DOCS",
    resetBtn: "RESET",
    langLabel: "VI",
    tabs: {
      redteam: "Payload & Nonce",
      mcpPin: "MCP Pinning",
      approvals: "HITL & Merkle",
      canary: "Canary & EU Act",
      policy: "Policy Sandbox",
    },
    rail: {
      postureTitle: "DEFENSE POSTURE",
      verdictLabel: "Verdict",
      riskLabel: "Risk Score",
      piiLabel: "PII / Secrets",
      breakerLabel: "Token Breaker",
      vectorsTitle: "OWASP ATTACK VECTORS",
      actionsTitle: "LIVE PERIMETER ACTIONS",
      injectRugPullBtn: "Inject MCP Rug-Pull",
      restoreRugPullBtn: "Restore MCP Pins",
      tripBreakerBtn: "Trip Token Breaker",
      resetBreakerBtn: "Reset Breaker",
      openWorkbenchBtn: "Policy & Audit Lab",
      findingsTitle: "INTERCEPT TELEMETRY",
      selectedGateTitle: "INSPECTED GATE",
      allGatesBtn: "All Gates",
      presetShortTitles: {
        "indirect-rag": "Indirect RAG",
        "base64-smuggle": "Base64 Exfil",
        "unicode-zw": "Unicode Tag",
        "md-beacon": "MD Beacon",
        "sql-chain": "SQL Chain",
        "pii-secret": "PII + Key",
        "high-risk-wire": "Wire HITL",
        "benign-clean": "Benign Query",
      },
    },
    workbench: {
      sectionTitle: "DEEP SECURITY WORKBENCH & AUDIT LABS",
      sectionSub: "Deterministic parity across FE TypeScript & FastAPI Python kernels",
      merkleRootLabel: "MERKLE ROOT",
      exportSarifBtn: "Export SARIF 2.1",
      printReportBtn: "A4 Compliance PDF",
      breakerTitle: "LLM10 TOKEN-RATE CIRCUIT BREAKER",
      breakerWindowLabel: "WINDOW TOKENS",
      breakerReqLabel: "CALL TOKENS",
      breakerViolationsLabel: "VIOLATIONS",
      breakerEvalBtn: "EVALUATE BREAKER",
      breakerStateLabel: "STATE",
      breakerUtilLabel: "UTILIZATION",
      owaspStripTitle: "LIVE OWASP LLM01-10 POSTURE",
    },
    kpis: {
      inspectionsLabel: "5-GATE BLOCKS",
      inspectionsSub: "Blocked / Total",
      mcpIntegrityLabel: "MCP SHA-256",
      mcpIntegritySub: "Supply-Chain Pins",
      canaryTrapLabel: "CANARY TRAP",
      canaryTrapArmed: "ARMED / 0 LEAK",
      canaryTrapTripped: "EXFIL BLOCKED",
      policySandboxLabel: "POLICY JUDGE",
      policySandboxSub: "Denied / Total",
      euComplianceLabel: "EU AI ACT ART.15",
      euComplianceSub: "NIST RMF 2.0",
    },
    bannerReady:
      "NORAD 5-Gate Optical Airlock armed. Click any 3D gate, fire OWASP vectors, or scroll to Deep Security Labs.",
    bannerReset:
      "Optical airlock, MCP pins, Canary trap, Token Breaker, Policy Sandbox, and Merkle SIEM chain reset.",
    skeletonLoading3d: "INITIALIZING NORAD 3D OPTICAL AIRLOCK...",
    skeletonLoadingTab: "LOADING DEEP SECURITY WORKBENCH...",
    perimeter: {
      header: "5-GATE OPTICAL AIRLOCK TUNNEL",
      verdict: "VERDICT",
      fallback: "[3D AIRLOCK FALLBACK]",
      layers: ["L1 NORM", "L2 INJECT", "L3 PII", "L4 NONCE", "L5 HITL"],
      camHero: "Tunnel Hero",
      camGate: "Gate Macro",
      camVault: "LLM Vault",
      camTop: "Top-Down",
      lightingNorad: "NORAD Bunker",
      lightingFlood: "Flood Light",
      lightingNoradBtn: "Lighting: NORAD",
      lightingFloodBtn: "Lighting: Flood",
      cutawayBtn: "Cutaway",
      cutawayOn: "Cutaway Open",
      clickHint: "Click 3D Gate / Vault · Drag Orbit",
      zoomHint: "Ctrl+Scroll Zoom · Wheel Scrolls Page",
      quarantineChamber: "QUARANTINE CHAMBER",
      llmCoreVault: "ARMORED LLM CORE VAULT",
      livingDefenseTitle: "AI FIREWALL LIVING DEFENSE",
      autoCycleOn: "Auto: ON",
      autoCycleOff: "Auto: OFF",
      guardrailConsoleTitle: "GUARDRAIL POLICY CONSOLE",
      interceptorTurretTitle: "SENTINEL DEFENSE LASER-TURRET",
      interceptorDroneTitle: "QUARANTINE INTERCEPTOR DRONE",
      tourBtn: "Tour",
      tourActivePrefix: "Tour",
      tourStopBtn: "Exit",
      tourPrevLabel: "Prev",
      tourNextLabel: "Next",
      soundOffBtn: "Sound: OFF",
      soundOnBtn: "Sound: ON",
      soundAriaLabel: "Toggle AI Firewall Perimeter Audio Foley",
    },
    redteam: {
      envelopeTitle: "L4 NONCE CONTEXT ENVELOPE",
      piiMasked: "PII Masked",
      b64Decoded: "Base64 Decoded",
      yes: "YES",
      no: "NO",
      selectorTitle: "PAYLOAD PLAYGROUND & ENTROPY SCRUBBER",
      sourceLabel: "UNTRUSTED SOURCE",
      toolLabel: "REQUESTED TOOL",
      toolNone: "(Read-only / None)",
      inspectBtn: "INSPECT THROUGH 5-GATE FIREWALL",
      telemetryTitle: "INTERCEPT TELEMETRY",
      zeroThreats: "Zero threats detected. Payload safely isolated in nonce envelope.",
      evidencePrefix: "Evidence:",
    },
    mcp: {
      title: "MCP TOOL MANIFEST SHA-256 PINNING",
      description:
        "Malicious remote MCP servers silently mutate tool descriptions after approval to exfiltrate secrets. Toggle simulated rug-pull drift below to verify fail-closed quarantine.",
      pinnedHashLabel: "Pinned SHA-256",
      runtimeHashLabel: "Runtime SHA-256",
      statusVerified: "PIN VERIFIED",
      statusQuarantined: "QUARANTINED",
      baselineDescLabel: "APPROVED BASELINE DESCRIPTION:",
      observedDescLabel: "OBSERVED RUNTIME DESCRIPTION:",
      simulateBtn: "SIMULATE MCP RUG-PULL DRIFT",
      restoreBtn: "RESTORE VERIFIED MANIFEST",
    },
    approvals: {
      queueTitle: "ACTION-BOUND HITL QUORUM QUEUE",
      agentLabel: "Agent",
      digestLabel: "Action Digest",
      approveBtn: "APPROVE DIGEST",
      tamperBtn: "TOCTOU TAMPER",
      rejectBtn: "REJECT",
      siemTitle: "MERKLE SHA-256 SIEM AUDIT LEDGER",
      tamperRowBtn: "TAMPER ROW #2",
    },
    canary: {
      headerTitle: "CANARY HONEY-TOKEN TRAP & EU AI ACT ART. 15",
      headerDesc:
        "Deterministic honey-tokens catch verbatim, Base64, Hex, URL-beacon, and obfuscated exfiltration in real time, computing EU AI Act Art. 15 & NIST AI RMF 2.0 dossiers.",
      generatorTitle: "CANARY GENERATOR & PROMPT ARMER",
      tenantLabel: "TENANT ID",
      sessionLabel: "SESSION ID",
      classLabel: "CLASS",
      activeTokenLabel: "ARMED HONEY-TOKEN",
      tokenShaLabel: "TOKEN SHA-256",
      promptPreviewLabel: "ARMED SYSTEM PROMPT",
      arenaTitle: "COVERT EXFILTRATION & SEMANTIC DLP",
      outputLabel: "MODEL OUTPUT STREAM",
      scanBtn: "SCAN OUTPUT FOR CANARY & DLP",
      verdictLabel: "VERDICT",
      channelsLabel: "CHANNELS TRIGGERED",
      redactedOutputLabel: "REDACTED EGRESS OUTPUT",
      noLeaksMsg: "Zero canary exfiltration or DLP secret leaks detected.",
      scorecardTitle: "EU AI ACT ART. 15 & NIST RMF 2.0",
      radarTitle: "DEFENSE PILLAR RADAR",
      owaspMatrixTitle: "OWASP LLM01-10 & ASI01-10 MATRIX",
      llmTabBtn: "OWASP LLM",
      asiTabBtn: "OWASP ASI",
      exportDossierBtn: "Export JSON Dossier",
      attestationLabel: "SHA-256 ATTESTATION",
      euActLabel: "EU AI ACT",
      nistRmfLabel: "NIST RMF",
      overallGradeLabel: "GRADE",
    },
    policy: {
      headerTitle: "ZERO-TRUST POLICY DSL & TOOL SANDBOX",
      headerDesc:
        "Fail-closed RBAC sandbox enforcing tool allowlists, SQL read-only AST guards, spend caps, rate budgets, and SSRF-hardened egress allowlists.",
      editorTitle: "CAPABILITY POLICY EDITOR",
      roleSelectLabel: "AGENT ROLE",
      readOnlySqlLabel: "SQL READ-ONLY",
      requireHttpsLabel: "HTTPS EGRESS",
      maxSpendLabel: "MAX CALL ($)",
      maxSessionSpendLabel: "SESSION CAP ($)",
      hitlThresholdLabel: "HITL THRESH ($)",
      rateLimitLabel: "RATE (/MIN)",
      allowedToolsLabel: "ROLE TOOL ALLOWLIST",
      egressDomainsLabel: "ALLOWED EGRESS DOMAINS",
      sandboxTitle: "TOOL-CALL SANDBOX EVALUATOR",
      scenarioLabel: "SCENARIOS",
      toolInputLabel: "TOOL NAME",
      spendInputLabel: "SPEND ($)",
      sessionUsedLabel: "USED ($)",
      callsWindowLabel: "CALLS",
      egressUrlLabel: "EGRESS URL",
      sqlQueryLabel: "SQL QUERY",
      evalBtn: "EVALUATE TOOL CALL",
      denyTraceTitle: "5-GATE DENY-TRACE AUDIT",
      sqlAstLabel: "SQL AST VERDICT",
      yamlTitle: "POLICY-AS-CODE YAML",
      exportYamlBtn: "Export YAML",
      policyDigestLabel: "POLICY SHA-256",
      remainingBudgetLabel: "REMAINING",
      passBadge: "PASS",
      failBadge: "DENY",
    },
    shortcuts: {
      title: "KEYBOARD SHORTCUTS",
      tabsLabel: "Switch Labs",
      playPauseLabel: "Play / Pause 3D",
      resetCamLabel: "Reset Camera",
      langLabel: "Toggle EN / VI",
      legendLabel: "Shortcuts",
      closeBtn: "ESC",
    },
  },
  vi: {
    appTitle: "SENTINEL // TƯỜNG LỬA AI AGENT",
    appBadge: "OWASP LLM + ASI",
    appSubtitle: "Hầm Quang 5 Cổng · Ghim MCP · Sổ Cái Merkle",
    twinModeBadge: "BẢN SAO TẤT ĐỊNH",
    mcpVerified: "MCP HỢP LỆ",
    mcpQuarantined: "CÁCH LY MCP",
    siemOk: "MERKLE SIEM OK",
    siemBroken: "ĐỨT CHUỖI @",
    docsBtn: "TÀI LIỆU",
    resetBtn: "ĐẶT LẠI",
    langLabel: "EN",
    tabs: {
      redteam: "Payload & Nonce",
      mcpPin: "Ghim MCP",
      approvals: "HITL & Merkle",
      canary: "Canary & EU Act",
      policy: "Policy Sandbox",
    },
    rail: {
      postureTitle: "TRẠNG THÁI PHÒNG THỦ",
      verdictLabel: "Phán quyết",
      riskLabel: "Điểm rủi ro",
      piiLabel: "PII / Bí mật",
      breakerLabel: "Ngắt Token",
      vectorsTitle: "VECTOR TẤN CÔNG OWASP",
      actionsTitle: "TÁC VỤ VÀNH ĐAI TRỰC TIẾP",
      injectRugPullBtn: "Bơm Rug-Pull MCP",
      restoreRugPullBtn: "Khôi phục MCP",
      tripBreakerBtn: "Ngắt Mạch Token",
      resetBreakerBtn: "Mở Lại Mạch",
      openWorkbenchBtn: "Phòng Lab Policy",
      findingsTitle: "NHẬT KÝ CHẶN ĐỨNG",
      selectedGateTitle: "CỔNG ĐANG SOI",
      allGatesBtn: "Mọi cổng",
      presetShortTitles: {
        "indirect-rag": "RAG Gián tiếp",
        "base64-smuggle": "Base64 Ẩn",
        "unicode-zw": "Ẩn Unicode",
        "md-beacon": "Beacon Ảnh",
        "sql-chain": "Chèn SQL",
        "pii-secret": "PII + Khóa",
        "high-risk-wire": "Chuyển tiền",
        "benign-clean": "Truy vấn sạch",
      },
    },
    workbench: {
      sectionTitle: "BÀN KỸ THUẬT BẢO MẬT & KIỂM TOÁN SÂU",
      sectionSub: "Đồng nhất tuyệt đối giữa lõi TypeScript FE và FastAPI Python",
      merkleRootLabel: "GỐC MERKLE",
      exportSarifBtn: "Xuất SARIF 2.1",
      printReportBtn: "In PDF Tuân thủ",
      breakerTitle: "CẦU DAO NGẮT MẠCH TOKEN LLM10",
      breakerWindowLabel: "TOKEN ĐÃ DÙNG",
      breakerReqLabel: "TOKEN GỌI MỚI",
      breakerViolationsLabel: "VI PHẠM",
      breakerEvalBtn: "KIỂM TRA CẦU DAO",
      breakerStateLabel: "TRẠNG THÁI",
      breakerUtilLabel: "TẢI SỬ DỤNG",
      owaspStripTitle: "TRẠNG THÁI OWASP LLM01-10 TRỰC TIẾP",
    },
    kpis: {
      inspectionsLabel: "CHẶN 5 CỔNG",
      inspectionsSub: "Đã chặn / Tổng",
      mcpIntegrityLabel: "GHIM SHA-256",
      mcpIntegritySub: "Chuỗi cung ứng",
      canaryTrapLabel: "BẪY CANARY",
      canaryTrapArmed: "ĐÃ GÀI / AN TOÀN",
      canaryTrapTripped: "CHẶN RÒ RỈ",
      policySandboxLabel: "THẨM ĐỊNH LUẬT",
      policySandboxSub: "Từ chối / Tổng",
      euComplianceLabel: "EU AI ACT Đ.15",
      euComplianceSub: "NIST RMF 2.0",
    },
    bannerReady:
      "Hầm quang 5 cổng NORAD đã kích hoạt. Bấm trực tiếp vào cổng 3D, bắn vector OWASP hoặc cuộn xuống Phòng Lab.",
    bannerReset:
      "Đã đặt lại toàn bộ hầm quang 3D, ghim MCP, bẫy Canary, Cầu dao Token, Policy Sandbox và sổ cái Merkle.",
    skeletonLoading3d: "ĐANG KHỞI TẠO HẦM QUANG 3D NORAD...",
    skeletonLoadingTab: "ĐANG NẠP BÀN KỸ THUẬT BẢO MẬT...",
    perimeter: {
      header: "HẦM QUANG PHÒNG VỆ 5 CỔNG",
      verdict: "PHÁN QUYẾT",
      fallback: "[DỰ PHÒNG 3D]",
      layers: ["L1 CHUẨN", "L2 TIÊM", "L3 PII", "L4 NONCE", "L5 HITL"],
      camHero: "Hầm 3D",
      camGate: "Cận cổng",
      camVault: "Lõi LLM",
      camTop: "Mặt bằng",
      lightingNorad: "Hầm NORAD",
      lightingFlood: "Đèn soi sáng",
      lightingNoradBtn: "Đèn: NORAD",
      lightingFloodBtn: "Đèn: Soi sáng",
      cutawayBtn: "Mặt cắt",
      cutawayOn: "Đang cắt lớp",
      clickHint: "Bấm Cổng 3D / Lõi · Kéo để xoay",
      zoomHint: "Ctrl+Cuộn để Zoom · Cuộn để lướt trang",
      quarantineChamber: "BUỒNG CÁCH LY ĐỘC HẠI",
      llmCoreVault: "KÉT LÕI LLM BỌC GIÁP",
      livingDefenseTitle: "PHÒNG THỦ AI TRỰC QUAN",
      autoCycleOn: "Tự động: BẬT",
      autoCycleOff: "Tự động: TẮT",
      guardrailConsoleTitle: "BÀN CHÍNH SÁCH GUARDRAIL",
      interceptorTurretTitle: "THÁP PHÁO LASER SENTINEL",
      interceptorDroneTitle: "DRONE ÁP GIẢI CÁCH LY",
      tourBtn: "Tham Quan",
      tourActivePrefix: "Tham Quan",
      tourStopBtn: "Thoát",
      tourPrevLabel: "Trước",
      tourNextLabel: "Tiếp",
      soundOffBtn: "Âm Thanh: TẮT",
      soundOnBtn: "Âm Thanh: BẬT",
      soundAriaLabel: "Bật tắt âm thanh tường lửa AI",
    },
    redteam: {
      envelopeTitle: "PHONG BÌ CÁCH LY NONCE L4",
      piiMasked: "PII đã che",
      b64Decoded: "Giải Base64",
      yes: "CÓ",
      no: "KHÔNG",
      selectorTitle: "THỬ NGHIỆM PAYLOAD & LỌC ENTROPY",
      sourceLabel: "NGUỒN DỮ LIỆU",
      toolLabel: "CÔNG CỤ YÊU CẦU",
      toolNone: "(Chỉ đọc / Không)",
      inspectBtn: "KIỂM TRA QUA 5 CỔNG QUANG",
      telemetryTitle: "NHẬT KÝ CHẶN ĐỨNG",
      zeroThreats: "Không phát hiện mối đe dọa. Dữ liệu an toàn trong phong bì Nonce.",
      evidencePrefix: "Bằng chứng:",
    },
    mcp: {
      title: "GHIM SHA-256 MANIFEST CÔNG CỤ MCP",
      description:
        "Máy chủ MCP độc hại có thể âm thầm sửa mô tả công cụ sau khi duyệt để đánh cắp khóa bí mật. Mô phỏng rug-pull bên dưới để kiểm chứng cơ chế cách ly.",
      pinnedHashLabel: "SHA-256 đã ghim",
      runtimeHashLabel: "SHA-256 thực thi",
      statusVerified: "ĐÃ XÁC THỰC",
      statusQuarantined: "ĐÃ CÁCH LY",
      baselineDescLabel: "MÔ TẢ CHUẨN ĐÃ DUYỆT:",
      observedDescLabel: "MÔ TẢ KHI THỰC THI:",
      simulateBtn: "MÔ PHỎNG RUG-PULL MCP",
      restoreBtn: "KHÔI PHỤC MANIFEST CHUẨN",
    },
    approvals: {
      queueTitle: "HÀNG ĐỢI DUYỆT HITL GẮN BĂM",
      agentLabel: "Agent",
      digestLabel: "Băm hành động",
      approveBtn: "DUYỆT BĂM",
      tamperBtn: "SỬA TOCTOU",
      rejectBtn: "TỪ CHỐI",
      siemTitle: "SỔ CÁI SIEM CHUỖI MERKLE SHA-256",
      tamperRowBtn: "GIẢ MẠO DÒNG #2",
    },
    canary: {
      headerTitle: "BẪY CANARY HONEY-TOKEN & EU AI ACT Đ.15",
      headerDesc:
        "Mã bẫy mật mã tất định phát hiện rò rỉ nguyên văn, Base64, Hex, URL-beacon và ẩn ký tự theo thời gian thực, xuất hồ sơ EU AI Act & NIST RMF 2.0.",
      generatorTitle: "BỘ SINH CANARY & GÀI MỒI",
      tenantLabel: "MÃ TENANT",
      sessionLabel: "MÃ PHIÊN",
      classLabel: "PHÂN LOẠI",
      activeTokenLabel: "MÃ BẪY ĐANG GÀI",
      tokenShaLabel: "SHA-256 MÃ BẪY",
      promptPreviewLabel: "SYSTEM PROMPT ĐÃ GÀI",
      arenaTitle: "MÔ PHỎNG RÒ RỈ & DLP NGỮ NGHĨA",
      outputLabel: "ĐẦU RA MÔ HÌNH",
      scanBtn: "QUÉT CANARY & BÍ MẬT DLP",
      verdictLabel: "PHÁN QUYẾT",
      channelsLabel: "KÊNH BỊ BẮT",
      redactedOutputLabel: "ĐẦU RA SAU KHI CHE",
      noLeaksMsg: "Không phát hiện rò rỉ Canary hay khóa bí mật DLP.",
      scorecardTitle: "ĐIỂM TUÂN THỦ EU AI ACT & NIST",
      radarTitle: "RADAR TRỤ CỘT PHÒNG THỦ",
      owaspMatrixTitle: "MA TRẬN OWASP LLM01-10 & ASI01-10",
      llmTabBtn: "OWASP LLM",
      asiTabBtn: "OWASP ASI",
      exportDossierBtn: "Xuất Hồ Sơ JSON",
      attestationLabel: "CHỨNG THỰC SHA-256",
      euActLabel: "EU AI ACT",
      nistRmfLabel: "NIST RMF",
      overallGradeLabel: "HẠNG",
    },
    policy: {
      headerTitle: "CHÍNH SÁCH ZERO-TRUST & SANDBOX CÔNG CỤ",
      headerDesc:
        "Bộ thẩm định quyền công cụ fail-closed áp đặt danh sách công cụ theo vai trò, phân tích AST SQL chỉ đọc, hạn mức chi tiêu và danh sách tên miền egress.",
      editorTitle: "CHỈNH SỬA CHÍNH SÁCH",
      roleSelectLabel: "VAI TRÒ AGENT",
      readOnlySqlLabel: "SQL CHỈ ĐỌC",
      requireHttpsLabel: "EGRESS HTTPS",
      maxSpendLabel: "GIỚI HẠN ($)",
      maxSessionSpendLabel: "NGÂN SÁCH ($)",
      hitlThresholdLabel: "NGƯỠNG HITL ($)",
      rateLimitLabel: "TẦN SUẤT (/P)",
      allowedToolsLabel: "CÔNG CỤ ĐƯỢC PHÉP",
      egressDomainsLabel: "TÊN MIỀN EGRESS",
      sandboxTitle: "THẨM ĐỊNH LỆNH GỌI CÔNG CỤ",
      scenarioLabel: "KỊCH BẢN",
      toolInputLabel: "CÔNG CỤ",
      spendInputLabel: "CHI TIÊU ($)",
      sessionUsedLabel: "ĐÃ CHI ($)",
      callsWindowLabel: "LƯỢT GỌI",
      egressUrlLabel: "URL EGRESS",
      sqlQueryLabel: "TRUY VẤN SQL",
      evalBtn: "THẨM ĐỊNH LỆNH GỌI",
      denyTraceTitle: "DẤU VẾT THẨM ĐỊNH 5 CỔNG",
      sqlAstLabel: "PHÂN TÍCH AST SQL",
      yamlTitle: "BẢN KHAI BÁO POLICY YAML",
      exportYamlBtn: "Xuất YAML",
      policyDigestLabel: "BĂM SHA-256",
      remainingBudgetLabel: "CÒN LẠI",
      passBadge: "ĐẠT",
      failBadge: "TỪ CHỐI",
    },
    shortcuts: {
      title: "PHÍM TẮT HỆ THỐNG",
      tabsLabel: "Chuyển Lab",
      playPauseLabel: "Chạy / Dừng 3D",
      resetCamLabel: "Đặt lại Camera",
      langLabel: "Đổi EN / VI",
      legendLabel: "Phím tắt",
      closeBtn: "ESC",
    },
  },
};
