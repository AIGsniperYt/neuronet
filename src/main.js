import { initDB, closeDB, getCurrentDBName, isDemoWorkspaceActive, deleteOnboardingDemoWorkspace, getSyncState, switchDBToAccount, deleteCurrentAccountDatabase, hasCurrentWorkspaceData, ACTIVE_DB_NAME_KEY, isCloudSyncRelevantChange, isScratchWorkspaceActive, openScratchWorkspace, resetScratchWorkspace, replacePinnedTools, addNode, addNodes, getAllNodes, getNode, deleteNode, addQuote, addQuotes, getAllQuotes, getQuote, deleteQuote, clearNodes, clearQuotes, clearCues, addCues, getQuotesForSubject, getAnalysisNodesForSubject, getDueQuotesForSubject, getDueAnalysisNodesForSubject, getQuotesReferencedByAnalysis, getAnalysesReferencingQuote, getPinnedTools, pinTool, unpinTool, setPinnedToolsOrder, getSubjects, getAllSubjects, addSubject, deleteSubject, renameSubject, mergeSubjects, setSubjectOrder, setSubjectLevel, ensureSubjectIdentity, addSubjects, clearSubjects, addCue, getAllCues, getCue, deleteCue, getCuesForQuote, getCuesForAnalysis, getCuesForSubject, updateCueLinks, getAllTags, addTag, deleteTag, findExistingQuote, findExistingQuoteByText, linkAnalysisToQuote, unlinkAnalysisFromQuote, getFormattedQuote, resolveQuoteInSource, addCard, addCards, getAllCards, getCard, getCardsForDeck, getCardsForDeckId, getCardsForQuote, getDueCardsForDeck, deleteCard, deleteCardsForDeck, clearCards, clearTags, addDeck, addDecks, getAllDecks, getDeck, getDecksForSubject, deleteDeckRecord, deleteDeck, clearDecks, ensureDeckMembership, sortDecksByCreated, buildDeckForest, flattenDeckTree, getDeckDescendantIds, groupDecksBySubject, getDeckPath, describeDeckDeletion, UNSORTED_DECK_NAME, addHeap, addHeaps, getAllHeaps, getHeap, deleteHeap, clearHeaps, addTask, addTasks, getAllTasks, deleteTask, clearTasks, addCommitment, addCommitments, getAllCommitments, deleteCommitment, clearCommitments, getLearnerProfile, saveLearnerProfile, persistMemoryAttempt, clearLearningEvidence, clearLearnerProfiles, getAllLearningEvidence, getAllLearnerProfiles, replaceLearningEvidence, replaceLearnerProfiles, getAllExamQuestions, getAllExamQuestionAttempts, saveExamQuestion, archiveExamQuestion, persistExamQuestionAttempt, replaceExamQuestionData, clearExamQuestionData, getAllLearningSessions, getLearningSession, saveLearningSession, replaceLearningSessions, clearLearningSessions, getAllSchedulerPlanRevisions, saveSchedulerPlanRevision, replaceSchedulerPlanRevisions, clearSchedulerPlanRevisions, getAllAssessments, saveAssessment, replaceAssessmentData, clearAssessments, getAllTopics, saveTopic, archiveTopic, getAllTopicRevisionEvents, recordTopicRevision, replaceTopicData, clearTopicData, addJournal, addJournals, getJournal, getAllJournals, deleteJournal, clearJournals, clearActivityEvents, getAllExamQuestionMarkingRevisions, persistExamQuestionMarkingRevision, getAllErrorLogEntries, saveErrorLogEntry, deleteErrorLogEntry, replaceErrorLogEntries, clearErrorLogEntries } from "./db.js";
import { syncLocalWithCloud, syncNow, restoreCloudToDevice, isCloudSyncActive } from "./sync.js";
import { isPristineDemoDataset } from "./demoDataGuard.js";
import { createOnboarding } from "./onboarding.js";
import { createSystemMessages } from "./systemMessages.js";
import { prepareGoogleAuth, startGoogleLogin as startGoogleOAuthLogin, getAuthToken, clearAuthToken, authHeaders, getOrCreateDeviceId, AUTH_TOKEN_KEY, rememberVerifiedAuthSession, getVerifiedAuthSession, assertAuthSessionCurrent } from "./auth.js";
import { getDataInsights, getActivitySummarySince } from "./dataInsights.js";
import { initAnalysisToolV2 } from "./tools/analysisTool.js";
import { dialog } from "./tools/dialog.js";
import { initMemoryTool, STUDY_COMPLETE_EVENT } from "./tools/memoryTool.js";
import { initMindmapTool } from "./tools/mindmapTool.js";
import { summarizeSignals } from "./tools/studyItem.js";
import { initTrackerTool } from "./tools/trackerTool.js";
import { install as installDiag } from "./tools/diag.js";
import { initScraperTool } from "./tools/scraperTool.js";
import { initTasksTool } from "./tools/tasksTool.js";
import { initExamQuestionTool } from "./tools/examQuestionTool.js";
import { initErrorLogTool } from "./tools/errorLogTool.js";
import { initSchedulerTool } from "./tools/schedulerTool.js";
import { initTimerTool } from "./tools/timerTool.js";
import { initJournalTool } from "./tools/journalTool.js";
import { initDataObservatory } from "./tools/dataObservatory.js";
import { initTimerDock } from "./timerDock.js";
import { createTimerStore } from "./timerEngine.js";
import { SIDEBAR_VISIBILITIES, initSidebarMode, isHoverMode, sidebarVisibilityMode } from "./sidebarMode.js";
import { buildDailyPlan } from "./tools/planModel.js";
import { addDays, completeOccurrence, findAutoCreditCommitment, formatCadence, skipOccurrence, undoOccurrence } from "./tools/commitmentsModel.js";
import { estimateCardsMs } from "./tools/sessionEta.js";
import { formatDueLabel, toDateKey } from "./tools/tasksModel.js";
import { flushBoundaryCache } from "./tools/gradeBoundaries.js";
import { SCHEMA_VERSION, assertCurrentDataset } from "./schema.js";
import { initCanvas } from "./canvas.js";
import { parseSubjectName, subjectKey, groupSubjectRecords, compareSubjectRecords } from "./subjectModel.js";
import { getDeviceMode, setDeviceMode } from "./device.js";

initCanvas();

addEventListener("pagehide", () => flushBoundaryCache());

const canvasEl = window.__neuronetCanvas.getCanvas();
const ctx = window.__neuronetCanvas.getCtx();

const BACKEND = "https://neuronet-backend.onrender.com";
const PENDING_CLOUD_RESTORE_KEY = "neuronet.pending-cloud-restore.v1";
const SCRATCH_PREVIEW_MODE_KEY = "neuronet.scratch-preview-mode.v1";
const SCRATCH_PREVIEW_RETURN_DB_KEY = "neuronet.scratch-preview-return-db.v1";
function isScratchPreviewMode(){try{return localStorage.getItem(SCRATCH_PREVIEW_MODE_KEY)==="1";}catch{return false;}}
let DB_READY = false;
const DEMO_MODE = false; // production uses the canonical "neuronet" local database
window.APP_VERSION = "v10"; // change per branch
window.DEMO_MODE = DEMO_MODE;
const AUTH_ENABLED = true;
const CLOUD_SYNC_ENABLED = true; // live Cloudflare bridge verified; begin controlled end-to-end acceptance
window.CLOUD_SYNC_ENABLED = CLOUD_SYNC_ENABLED;
window.neuronetAccountReady = false;
window.neuronetDeviceMode = null;
window.currentUser = null;
const USE_AUTH = AUTH_ENABLED;
const USE_CLOUD_SYNC = CLOUD_SYNC_ENABLED;
if (USE_AUTH) {
  prepareGoogleAuth().catch((error) => {
    console.warn("[AUTH] Google sign-in is not ready yet:", error.message);
  });
}
const DEFAULT_PROFILE = {
  name: "Offline Mode",
  email: "local@device",
  picture: "https://via.placeholder.com/40"
};

let syncDebounceTimer = null;

let currentToolName = "";
let previousToolName = "";
let currentSubject = null;
let currentSubjectId = null;
let toolContainer;

// A timer is device UI state, so it lives in localStorage rather than the DB.
const timerStore = createTimerStore({ storage: window.localStorage });
window.__neuronetTimerStore = timerStore;

// The sidebar layout is a device preference shared by the shell and the timer.
let sidebarModeController = null;
let systemMessages = null;

// A completed timer answers with a pulse across the neural background, so the
// app feels like it noticed. Decorative only: respect reduced-motion and the
// existing neural-background off switch.
function pulseNeuralBackground() {
  if (document.documentElement.dataset.neural === "off") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const api = window.__neuronetCanvas;
  if (!api?.triggerRadialPulse) return;
  const canvas = document.getElementById("neuronet");
  if (!canvas) return;
  api.triggerRadialPulse(canvas.width / 2, canvas.height / 2, 2.4);
  api.triggerRandomNodes?.(9, 0.55);
}

timerStore.subscribe((state, meta) => {
  if (meta.type === "finish") pulseNeuralBackground();
});

const tools = {
  analysis: {
    file: "analysis.html",
    init: (context) => initAnalysisToolV2({
      getAllNodes,
      getAllQuotes,
      getAllCues,
      getSubjects,
      getAllTags,
      getNode,
      addNode,
      addQuote,
      addCue,
      addTag,
      getQuote,
      getCue,
      getCuesForQuote,
      deleteQuote,
      deleteCue,
      removeCueEverywhere,
      backupLocalNodesToCloud,
      removeNodeEverywhere,
      removeQuoteEverywhere,
      normalizeHierarchyPath,
      buildSection,
      parseTags,
      escapeHtml,
      getNodeTimestamp,
      isSourceNode,
      findExistingQuote,
      findExistingQuoteByText,
      linkAnalysisToQuote,
      unlinkAnalysisFromQuote,
      getFormattedQuote,
      resolveQuoteInSource,
      recordActivity: (details = {}) => logActivity(details.subject || currentSubject, "analysis", details),
      toast
    }, context)
  },

  memory: {
    file: "memory.html",
    init: (context) => initMemoryTool({
      getAllNodes,
      getAllQuotes,
      getAllCues,
      addNode,
      addQuote,
      addCue,
      addSubject,
      getQuotesForSubject,
      getAnalysisNodesForSubject,
      getDueQuotesForSubject,
      getDueAnalysisNodesForSubject,
      getQuotesReferencedByAnalysis,
      getAnalysesReferencingQuote,
      getCuesForQuote,
      getCuesForSubject,
      deleteCue,
      deleteQuote,
      renameSubject,
      getNode,
      getNodeTimestamp,
      getCue,
      getQuote,
      getSubjects,
      getAllTopics,
      getFormattedQuote,
      resolveQuoteInSource,
      escapeHtml,
      addCard,
      addCards,
      getAllCards,
      getLearnerProfile,
      saveLearnerProfile,
      persistMemoryAttempt,
      saveErrorLogEntry,
      getCard,
      getCardsForDeck,
      getCardsForDeckId,
      getCardsForQuote,
      deleteCard,
      addDeck,
      getAllDecks,
      getDeck,
      getDecksForSubject,
      deleteDeckRecord,
      deleteDeck,
      sortDecksByCreated,
      buildDeckForest,
      flattenDeckTree,
      getDeckDescendantIds,
      groupDecksBySubject,
      getDeckPath,
      describeDeckDeletion,
      UNSORTED_DECK_NAME,
      addHeap,
      getAllHeaps,
      getHeap,
      deleteHeap
    }, context)
  },

  mindmap: {
    file: "mindmap.html",
    init: (context) => initMindmapTool({
      getAllNodes,
      getAllQuotes,
      getAllCues,
      getAllCards,
      addNode,
      addQuote,
      addCue,
      deleteNode,
      deleteQuote,
      deleteCue,
      deleteCard,
      removeNodeEverywhere,
      removeQuoteEverywhere,
      removeCueEverywhere,
      getAllTags,
      addTag,
      deleteTag,
      escapeHtml,
      linkAnalysisToQuote,
      unlinkAnalysisFromQuote,
      addHeap,
      getAllHeaps,
      getHeap,
      deleteHeap
    }, context)
  },
  tracker: {
    name: "Tracker",
    file: "tracker.html",
    init: (context) => initTrackerTool({
      getAllNodes,
      addNode,
      addNodes,
      deleteNode,
      getSubjects,
      setSubjectLevel,
      getAllExamQuestions,
      getAllExamQuestionAttempts,
      getAllExamQuestionMarkingRevisions,
      escapeHtml,
      activityToast
    }, context)
  },
  scraper: {
    name: "Scraper",
    file: "scraper.html",
    init: (context) => initScraperTool({
      getAllNodes,
      getSubjects,
      escapeHtml,
      activityToast
    }, context)
  },
  tasks: {
    name: "Tasks",
    file: "tasks.html",
    init: (context) => initTasksTool({
      getAllTasks,
      addTask,
      deleteTask,
      getAllCommitments,
      addCommitment,
      deleteCommitment,
      getSubjects,
      getAllTopics,
      escapeHtml
    }, context)
  },
  exam: {
    name: "Exam Questions",
    file: "exam.html",
    init: (context) => initExamQuestionTool({
      getAllExamQuestions,
      getAllExamQuestionAttempts,
      getAllExamQuestionMarkingRevisions,
      saveExamQuestion,
      archiveExamQuestion,
      persistExamQuestionAttempt,
      persistExamQuestionMarkingRevision,
      getSubjects,
      getAllTopics,
      getDueCardsForDeck,
      getDueAnalysisNodesForSubject,
      getLearnerProfile,
      getMemoryEtaHistory: () => readEtaHistory()
    }, context)
  },
  scheduler: {
    name: "Scheduler",
    file: "scheduler.html",
    init: (context) => initSchedulerTool({
      getSubjects,
      getAllTopics,
      saveTopic,
      archiveTopic,
      getAllTopicRevisionEvents,
      recordTopicRevision,
      getDueCardsForDeck,
      getDueAnalysisNodesForSubject,
      getAllCards,
      getAllNodes,
      getAllDecks,
      getAllHeaps,
      getAllTags,
      getAllQuotes,
      getAllCues,
      getAllTasks,
      addTask,
      getAllCommitments,
      getTimerHistory: () => timerStore.getHistory(),
      subscribeTimer: (listener) => timerStore.subscribe(listener),
      getAllExamQuestions,
      getAllExamQuestionAttempts,
      getAllLearningEvidence,
      getAllLearningSessions,
      getAllSchedulerPlanRevisions,
      saveSchedulerPlanRevision,
      getAllAssessments,
      saveAssessment,
      getLearningSession,
      saveLearningSession,
      getLearnerProfile,
      saveLearnerProfile,
      getMemoryEtaHistory: () => readEtaHistory(),
      isDemoWorkspaceActive,
      openTool: (toolName, toolContext) => loadTool(toolName, toolContext)
    }, context)
  },
  timer: {
    name: "Timer",
    file: "timer.html",
    init: () => initTimerTool({
      store: timerStore,
      onMinimise: () => minimiseCurrentTool()
    })
  },
  // STUB: journal persistence is IndexedDB today, planned move to PC/file
  // storage later. Keep this tool's storage access behind db.js helpers.
  journal: {
    name: "Journal",
    file: "journal.html",
    init: () => initJournalTool({
      getAllJournals,
      getJournal,
      addJournal,
      deleteJournal,
      escapeHtml,
      dialog,
      toast
    })
  },
  errorLog: {
    name: "Error Log",
    file: "error-log.html",
    init: () => initErrorLogTool({ getAllErrorLogEntries, saveErrorLogEntry, deleteErrorLogEntry, getAllSubjects, getAllTopics, dialog })
  },
  observatory: {
    name: "Cloud Sync",
    file: "observatory.html",
    init: () => initDataObservatory()
  }
};

const toolDefinitions = {
  analysis: { name: "Analysis", file: "analysis.html", icon: "fa-solid fa-pen-clip", desc: "Break a source into linked ideas and notes" },
  memory: { name: "Memory", file: "memory.html", icon: "fa-solid fa-brain", desc: "Practise recalling cards and ideas; your results guide future reviews" },
  mindmap: { name: "Mindmap", file: "mindmap.html", icon: "fa-solid fa-diagram-project", desc: "See your learning material as a map and connect related ideas" },
  tracker: { name: "Tracker", file: "tracker.html", icon: "fa-solid fa-chart-column", desc: "Track full past-paper sittings and review exam-practice progress" },
  scraper: { name: "Scraper", file: "scraper.html", icon: "fa-solid fa-download", desc: "Fetch grade boundaries from exam board spreadsheets" },
  tasks: { name: "Tasks", file: "tasks.html", icon: "fa-solid fa-list-check", desc: "Track schoolwork, revision and assignments in one list" },
  exam: { name: "Exam Questions", file: "exam.html", icon: "fa-solid fa-file-circle-question", desc: "Save exam questions, practise them and record where marks were lost" },
  scheduler: { name: "Scheduler", file: "scheduler.html", icon: "fa-solid fa-calendar-days", desc: "Choose what to study and prepare sessions that fit your available time" },
  timer: { name: "Timer", file: "timer.html", icon: "fa-solid fa-stopwatch", desc: "Pomodoro, countdown and stopwatch timers that dock over the rest of the app" },
  journal: { name: "Journal", file: "journal.html", icon: "fa-solid fa-book-open", desc: "A private space to reflect, think out loud, and keep a record of your insights" },
  errorLog: { name: "Error Log", file: "error-log.html", icon: "fa-solid fa-list-check", desc: "Review mistakes from Memory and exam practice; edit entries and open their original attempts" },
  observatory: { name: "Cloud Sync", file: "observatory.html", icon: "fa-solid fa-database", desc: "See what has synced, what is waiting, and resolve conflicts" }
};

// ========== AUTH & API ==========
function setProfileUI(user) {
  const pfp = document.getElementById("userPfp");
  const userName = document.getElementById("userName");
  const authActionBtn = document.getElementById("authActionBtn");
  const logoutBtn = document.getElementById("logoutBtn");
  const workspacePreviewBtn = document.getElementById("workspacePreviewBtn");
  const scratchWorkspaceBanner = document.getElementById("scratchWorkspaceBanner");
  const scratchPreview = isScratchPreviewMode();
  const activeUser = user || DEFAULT_PROFILE;

  if (pfp) pfp.src = activeUser.picture || DEFAULT_PROFILE.picture;
  if (userName) {
    userName.textContent = scratchPreview ? "New learner preview" : user ? user.name || user.email || "User" : DEFAULT_PROFILE.name;
  }

  if (authActionBtn) authActionBtn.style.display = user || scratchPreview ? "none" : "block";
  if (logoutBtn) logoutBtn.style.display = user && !scratchPreview ? "block" : "none";
  if (workspacePreviewBtn) {
    workspacePreviewBtn.style.display = "block";
    workspacePreviewBtn.textContent = scratchPreview ? "Return to previous workspace" : "Try as a new learner";
  }
  if (scratchWorkspaceBanner) {
    scratchWorkspaceBanner.hidden = !scratchPreview;
    scratchWorkspaceBanner.style.display = scratchPreview ? "flex" : "none";
  }
}

async function fetchUser() {
  if (!USE_AUTH) {
    window.currentUser = null;
    setProfileUI(null);
    return null;
  }
  const token = getAuthToken();
  if (!token) {
    window.currentUser = null;
    setProfileUI(null);
    return null;
  }
  try {
    const res = await fetch(`${BACKEND}/auth/user`, {
      headers: authHeaders({}, token),
      credentials: "omit",
      cache: "no-store"
    });
    if (getAuthToken() !== token) {
      throw new Error("The account changed while NeuroNet was verifying your session. Reload and try again.");
    }
    if (!res.ok) {
      if (res.status === 401 && getAuthToken() === token) clearAuthToken();
      throw new Error("Not logged in");
    }

    const user = await res.json();
    rememberVerifiedAuthSession(user, token);
    window.currentUser = user;
    setProfileUI(user);
    return user;
  } catch (error) {
    console.warn("[AUTH] Account session unavailable; continuing offline:", error.message);
    if (getAuthToken() === token) {
      window.currentUser = null;
      setProfileUI(null);
    }
    return null;
  }
}


const ONBOARDING_SAMPLE_TOOLS=["tasks","memory","exam","scheduler"];
const ONBOARDING_DEMO_SEEDED_KEY="neuronet:onboarding-demo-seeded:v3";
const ONBOARDING_DEMO_WEEKLY_WINDOWS=[
  {id:"demo-weekday-monday",weekday:1,startTime:"16:00",endTime:"21:00",source:"demo-default"},
  {id:"demo-weekday-tuesday",weekday:2,startTime:"16:00",endTime:"21:00",source:"demo-default"},
  {id:"demo-weekday-wednesday",weekday:3,startTime:"16:00",endTime:"21:00",source:"demo-default"},
  {id:"demo-weekday-thursday",weekday:4,startTime:"16:00",endTime:"21:00",source:"demo-default"},
  {id:"demo-weekday-friday",weekday:5,startTime:"16:00",endTime:"21:00",source:"demo-default"},
  {id:"demo-weekend-saturday",weekday:6,startTime:"10:00",endTime:"18:00",source:"demo-default"},
  {id:"demo-weekend-sunday",weekday:0,startTime:"10:00",endTime:"18:00",source:"demo-default"}
];
let onboardingController=null,demoReturnDatabaseName="",demoPreviousAccountReady=false;
async function seedOnboardingDemoWorkspace(){
  let previouslySeeded=false;
  try{previouslySeeded=localStorage.getItem(ONBOARDING_DEMO_SEEDED_KEY)==="1";}catch{}
  const existingData=await hasCurrentWorkspaceData();
  if(previouslySeeded&&existingData)return;

  // Upgrade old sample workspaces additively. Never wipe learner edits just
  // because the curated curriculum version has changed.
  const biology=await addSubject({name:"Biology",level:"A-level"});
  const chemistry=await addSubject({name:"Chemistry",level:"A-level"});
  const biologyTopics=[
    ["Biological molecules","Focus: carbohydrate, lipid and protein structures, water and inorganic ions. Check yourself: compare the roles of starch, glycogen, cellulose and triglycerides, and explain how structure relates to function."],
    ["Nucleic acids and DNA replication","Focus: DNA/RNA structure, complementary base pairing, semi-conservative replication and ATP. Check yourself: explain replication step by step and compare DNA with RNA."],
    ["Enzymes","Focus: enzyme action, temperature, pH, substrate concentration and inhibition. Check yourself: explain induced fit and interpret a rate experiment."],
    ["Cell structure and division","Focus: eukaryotic/prokaryotic structure, organelles, microscopy, the cell cycle and mitosis. Check yourself: compare cell types, practise magnification calculations and explain how mitosis produces genetically identical daughter cells."],
    ["Cell membranes and transport","Focus: fluid-mosaic membranes and transport mechanisms. Check yourself: distinguish diffusion, facilitated diffusion, osmosis, active transport and co-transport using concentration and water-potential gradients."],
    ["Cell recognition and the immune system","Focus: non-specific and specific immune responses, antigens, antibodies, phagocytosis, T cells, B cells and vaccination. Check yourself: compare cell-mediated and humoral responses."],
  ];
  const chemistryTopics=[
    ["Atomic structure","Focus: proton/neutron/electron properties, isotopes, mass spectrometry and electron configuration. Check yourself: interpret a mass spectrum and write electron configurations."],
    ["Amount of substance","Focus: mole calculations, reacting masses, gas volumes and solution concentration. Check yourself: move between mass, moles, particles, volume and concentration with units shown."],
    ["Bonding and structure","Focus: ionic, covalent and metallic bonding, molecular shapes, polarity and intermolecular forces. Check yourself: predict shape and explain how bonding affects physical properties."],
    ["Energetics","Focus: exothermic/endothermic changes, calorimetry, Hess cycles and bond enthalpies. Check yourself: calculate an enthalpy change and justify the sign."],
    ["Kinetics","Focus: rate equations, collision theory, Maxwell–Boltzmann distributions and catalysts. Check yourself: explain rate changes using successful collision frequency and energy."],
    ["Chemical equilibrium","Focus: dynamic equilibrium, Kc expressions and Le Chatelier’s principle. Check yourself: predict the effect of changing concentration, pressure and temperature."],
  ];
  const existingTopics=new Map((await getAllTopics()).map(topic=>[String(topic.id),topic]));
  for(const [order,[title,description]] of biologyTopics.entries()){
    const id="onboarding-demo-bio-"+String(order+1).padStart(2,"0");
    if(!existingTopics.has(id))await saveTopic({id,subjectId:biology.id,title,description,priority:3,order});
  }
  for(const [order,[title,description]] of chemistryTopics.entries()){
    const id="onboarding-demo-chem-"+String(order+1).padStart(2,"0");
    if(!existingTopics.has(id))await saveTopic({id,subjectId:chemistry.id,title,description,priority:3,order});
  }
  const retiredDemoTopicIds=[
    "onboarding-demo-bio-07","onboarding-demo-bio-08","onboarding-demo-bio-09",
    "onboarding-demo-chem-07","onboarding-demo-chem-08","onboarding-demo-chem-09",
    "onboarding-demo-chem-10","onboarding-demo-chem-11","onboarding-demo-chem-12"
  ];
  for(const id of retiredDemoTopicIds){
    const topic=existingTopics.get(id);
    if(topic&&topic.status!=="archived")await saveTopic({...topic,status:"archived",updatedAt:Date.now()});
  }

  const existingProfile=await getLearnerProfile();
  const profile=existingProfile?.profile||{};
  if(!profile.schedulerAvailability){
    await saveLearnerProfile({
      ...profile,
      schedulerAvailability:{
        timeZone:"Europe/London",
        weeklyWindows:ONBOARDING_DEMO_WEEKLY_WINDOWS.map(window=>({...window}))
      }
    });
  }else{
    const defaultWindows=new Map(ONBOARDING_DEMO_WEEKLY_WINDOWS.map(window=>[window.id,window]));
    let availabilityChanged=false;
    const weeklyWindows=(Array.isArray(profile.schedulerAvailability.weeklyWindows)?profile.schedulerAvailability.weeklyWindows:[]).map(window=>{
      const expected=defaultWindows.get(window.id);
      const isUnmarkedLegacyDefault=expected&&window.source==null&&window.weekday===expected.weekday&&window.startTime===expected.startTime&&window.endTime===expected.endTime;
      if(!isUnmarkedLegacyDefault)return window;
      availabilityChanged=true;
      return {...window,source:"demo-default"};
    });
    if(availabilityChanged){
      await saveLearnerProfile({
        ...profile,
        schedulerAvailability:{...profile.schedulerAvailability,weeklyWindows}
      });
    }
  }

  const existingDecks=await getAllDecks();
  const deck=existingDecks.find(item=>item.name==="Cell membranes"&&(item.subjectId===biology.id||item.subject===biology.key))||await addDeck({name:"Cell membranes",subject:biology.key,subjectId:biology.id,parentId:null});
  const existingCards=new Set((await getAllCards()).map(card=>String(card.id)));
  const sampleCards=[
    {id:"onboarding-demo-osmosis",front:"What is osmosis?",back:"The net movement of water molecules from higher to lower water potential through a partially permeable membrane.",deck:biology.key,deckId:deck.id,deckPath:[biology.key,deck.name],subjectId:biology.id,tags:["Osmosis","Cell membranes"],topicIds:["onboarding-demo-bio-05"]},
    {id:"onboarding-demo-active-transport",front:"Why does active transport require energy?",back:"It moves substances against their concentration gradient, so energy from ATP is required to drive the transport proteins.",deck:biology.key,deckId:deck.id,deckPath:[biology.key,deck.name],subjectId:biology.id,tags:["Active transport","Cell membranes"],topicIds:["onboarding-demo-bio-05"]},
    {id:"onboarding-demo-diffusion",front:"What determines the net direction of diffusion?",back:"Particles move randomly in both directions, but the net movement is from higher to lower concentration.",deck:biology.key,deckId:deck.id,deckPath:[biology.key,deck.name],subjectId:biology.id,tags:["Diffusion","Cell membranes"],topicIds:["onboarding-demo-bio-05"]}
  ];
  const missingCards=sampleCards.filter(card=>!existingCards.has(card.id));
  if(missingCards.length)await addCards(missingCards);

  const existingTasks=new Set((await getAllTasks()).map(task=>String(task.id)));
  if(!existingTasks.has("onboarding-demo-task")){
    await addTask({id:"onboarding-demo-task",title:"Explain osmosis without looking at the definition",notes:"Try to reconstruct the definition, then check the Memory deck.",subject:biology.key,subjectId:biology.id,dueDate:"",done:false});
  }
  const existingQuestions=new Set((await getAllExamQuestions()).map(question=>String(question.id)));
  if(!existingQuestions.has("onboarding-demo-exam-question")){
    await saveExamQuestion({
      id:"onboarding-demo-exam-question",
      prompt:"Explain how osmosis can cause a plant cell to become turgid.",
      markScheme:"Award up to four marks for: water enters by osmosis; water moves down a water-potential gradient; the cell vacuole expands; the contents press against the cell wall and create turgor.",
      totalMarks:4,context:{subjectId:biology.id,qualification:"A-level",examBoard:"AQA",topicIds:["onboarding-demo-bio-05"],skillIds:[]},
      tags:["Osmosis","Plant cells"],captureExposure:"unknown"
    });
  }
  if(!existingData)for(const id of ONBOARDING_SAMPLE_TOOLS)await pinTool(id);
  try{localStorage.setItem(ONBOARDING_DEMO_SEEDED_KEY,"1");}catch{}
}
async function refreshAfterWorkspaceSwitch(){
  currentSubjectId=null;
  returnToGlobalLaunchpad();
  await initPinnedToolsSidebar();
}
async function enterScratchPreviewWorkspace(){
  if(isScratchPreviewMode())return;
  if(isDemoWorkspaceActive())throw new Error("Exit the sample workspace before opening a new-learner preview.");
  if(isCloudSyncActive())throw new Error("Wait for cloud sync to finish before switching workspaces.");
  if(getPendingCloudRestoreAccount())throw new Error("Finish the pending cloud restore before opening a scratch workspace.");
  const returnName=getCurrentDBName();
  try{
    localStorage.setItem(SCRATCH_PREVIEW_RETURN_DB_KEY,returnName);
    localStorage.setItem(SCRATCH_PREVIEW_MODE_KEY,"1");
  }catch{throw new Error("NeuroNet could not save the workspace switch safely.");}
  clearTimeout(syncDebounceTimer);
  window.neuronetAccountReady=false;
  window.currentUser=null;
  window.neuronetDeviceMode=null;
  try{
    await openScratchWorkspace();
    setProfileUI(null);
    await refreshAfterWorkspaceSwitch();
    await onboardingController?.open({fresh:true});
    toast("You are in a blank, private learner workspace. Your previous workspace is untouched and cloud sync is disabled here.");
  }catch(error){
    try{
      localStorage.removeItem(SCRATCH_PREVIEW_MODE_KEY);
      localStorage.removeItem(SCRATCH_PREVIEW_RETURN_DB_KEY);
      localStorage.setItem(ACTIVE_DB_NAME_KEY,returnName);
    }catch{}
    window.location.reload();
    throw error;
  }
}
function returnFromScratchPreview(){
  if(!isScratchPreviewMode())return;
  try{
    const returnName=localStorage.getItem(SCRATCH_PREVIEW_RETURN_DB_KEY);
    if(returnName)localStorage.setItem(ACTIVE_DB_NAME_KEY,returnName);
    else localStorage.removeItem(ACTIVE_DB_NAME_KEY);
    localStorage.removeItem(SCRATCH_PREVIEW_MODE_KEY);
    localStorage.removeItem(SCRATCH_PREVIEW_RETURN_DB_KEY);
  }catch{toast("NeuroNet could not restore the previous workspace selection. Your data is still intact.");return;}
  window.location.reload();
}
async function resetScratchPreviewWorkspace(){
  if(!isScratchPreviewMode()||!isScratchWorkspaceActive())return;
  if(!window.confirm("Reset this blank learner workspace? All work created in this preview will be deleted. Your previous account or local workspace will remain untouched."))return;
  try{
    const reset=await resetScratchWorkspace();
    try{
      localStorage.removeItem("neuronet:onboarding:v1:"+encodeURIComponent(reset.previousDatabaseName));
      localStorage.removeItem("neuronet:onboarding:v1:"+encodeURIComponent(getCurrentDBName()));
    }catch{}
    await refreshAfterWorkspaceSwitch();
    await onboardingController?.open({fresh:true});
    toast("The learner preview is blank again. You can repeat the first-use journey.");
  }catch(error){toast(error.message||"Could not reset the learner workspace.");}
}
async function enterOnboardingDemoWorkspace(){
  if(isDemoWorkspaceActive()){toast("You are already in the sample workspace. Use Reset sample to start again.");return;}
  if(isCloudSyncActive())throw new Error("Cloud sync is currently running. Open the sample workspace after it finishes so your real database is never switched underneath a sync.");
  demoReturnDatabaseName=getCurrentDBName();
  demoPreviousAccountReady=Boolean(window.neuronetAccountReady);
  clearTimeout(syncDebounceTimer);
  window.neuronetAccountReady=false;
  closeDB();
  try{
    await initDB("neuronet-onboarding-demo-v1");
    DB_READY=true;
    await seedOnboardingDemoWorkspace();
    await refreshAfterWorkspaceSwitch();
    await onboardingController?.setDemoMode(true,{onExit:exitOnboardingDemoWorkspace,onReset:resetOnboardingDemoWorkspace});
    toast("You are exploring an isolated sample workspace. Your own data has not been changed.");
  }catch(error){
    try{await deleteOnboardingDemoWorkspace();}catch(cleanupError){console.warn("[ONBOARDING] Sample cleanup is deferred until its other tabs close:",cleanupError);}
    try{
      if(isDemoWorkspaceActive())closeDB();
      if(demoReturnDatabaseName)await initDB(demoReturnDatabaseName);
      DB_READY=true;
      window.neuronetAccountReady=demoPreviousAccountReady&&!!window.currentUser;
      await refreshAfterWorkspaceSwitch();
    }catch(restoreError){console.error("[ONBOARDING] Could not restore the original workspace:",restoreError);}
    demoReturnDatabaseName="";
    demoPreviousAccountReady=false;
    throw error;
  }
}
async function resetOnboardingDemoWorkspace(){
  if(!isDemoWorkspaceActive())return enterOnboardingDemoWorkspace();
  try{localStorage.removeItem(ONBOARDING_DEMO_SEEDED_KEY);}catch{}
  await deleteOnboardingDemoWorkspace();
  await initDB("neuronet-onboarding-demo-v1");
  DB_READY=true;
  await seedOnboardingDemoWorkspace();
  await refreshAfterWorkspaceSwitch();
  await onboardingController?.setDemoMode(true,{onExit:exitOnboardingDemoWorkspace,onReset:resetOnboardingDemoWorkspace});
  toast("The sample workspace has been restored to its original state.");
}
async function exitOnboardingDemoWorkspace(){
  if(!isDemoWorkspaceActive())return;
  const target=demoReturnDatabaseName||"neuronet";
  closeDB();
  await initDB(target);
  DB_READY=true;
  window.neuronetAccountReady=demoPreviousAccountReady&&!!window.currentUser&&!!getAuthToken();
  demoReturnDatabaseName="";
  demoPreviousAccountReady=false;
  await ensureSubjectIdentity();
  await ensureDeckMembership();
  await refreshAfterWorkspaceSwitch();
  await onboardingController?.setDemoMode(false);
  if(window.neuronetAccountReady)scheduleCloudSync();
  toast("Back in your original NeuroNet workspace. Your sample is saved separately for another visit.");
}
async function discardOnboardingDemoWorkspace(){
  if(isDemoWorkspaceActive())await exitOnboardingDemoWorkspace();
  await deleteOnboardingDemoWorkspace();
  try{localStorage.removeItem(ONBOARDING_DEMO_SEEDED_KEY);}catch{}
  toast("The sample workspace has been permanently deleted.");
}
function scheduleCloudSync() {
  if (isDemoWorkspaceActive() || !USE_CLOUD_SYNC || !window.currentUser || !window.neuronetAccountReady) return;
  clearTimeout(syncDebounceTimer);
  syncDebounceTimer = setTimeout(() => {
    syncNow(window.currentUser).catch((error) => {
      console.warn("[SYNC] Deferred sync failed; local changes remain queued:", error.message);
    });
  }, 900);
}

async function backupLocalNodesToCloud() {
  scheduleCloudSync();
}

async function syncAfterLogin() {
  if (isDemoWorkspaceActive() || !USE_CLOUD_SYNC || !window.currentUser || !window.neuronetAccountReady) return null;
  try {
    const summary = await syncLocalWithCloud(window.currentUser);
    console.info("[SYNC] Initial synchronisation complete:", summary);
    return summary;
  } catch (error) {
    console.warn("[SYNC] Initial synchronisation deferred:", error.message);
    return null;
  }
}

async function signOutAfterWorkspaceDeclined() {
  const token = getAuthToken();
  clearAuthToken();
  window.currentUser = null;
  window.neuronetAccountReady = false;
  window.neuronetDeviceMode = null;
  setProfileUI(null);
  if (token) {
    fetch(`${BACKEND}/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      credentials: "omit",
      cache: "no-store"
    }).catch(() => {});
  }
}

function getPendingCloudRestoreAccount() {
  try {
    return window.localStorage.getItem(PENDING_CLOUD_RESTORE_KEY) || "";
  } catch {
    return "__unreadable__";
  }
}

function showPendingCloudRestoreRecovery(
  message,
  actionLabel = "Reload NeuroNet",
  action = () => window.location.reload()
) {
  const overlay = document.getElementById("loadingOverlay");
  const loadingMessage = document.getElementById("loadingMessage");
  const checkmark = document.getElementById("loadingCheckmark");
  if (!overlay || !loadingMessage) return;
  overlay.style.display = "flex";
  overlay.classList.remove("fade-out", "completed");
  loadingMessage.textContent = message + "\n\nYour cloud copy has not been changed. Complete recovery before using this workspace.";
  checkmark?.classList.remove("show");

  let actionButton = document.getElementById("pendingCloudRestoreAction");
  if (!actionButton) {
    actionButton = document.createElement("button");
    actionButton.id = "pendingCloudRestoreAction";
    actionButton.type = "button";
    actionButton.className = "btn primary";
    actionButton.style.marginTop = "8px";
    overlay.appendChild(actionButton);
  }
  actionButton.textContent = actionLabel;
  actionButton.onclick = action;
}

function markPendingCloudRestore(accountId) {
  try {
    window.localStorage.setItem(PENDING_CLOUD_RESTORE_KEY, String(accountId));
  } catch {
    throw new Error("NeuroNet could not save the cloud-restore request. No workspace was changed.");
  }
}

function clearPendingCloudRestore(accountId) {
  try {
    if (getPendingCloudRestoreAccount() === String(accountId)) {
      window.localStorage.removeItem(PENDING_CLOUD_RESTORE_KEY);
    }
  } catch (error) {
    // A repeated restore is safer than accidentally starting an ordinary sync
    // before the confirmed cloud-authoritative restore has been completed.
    console.warn("[ACCOUNT] Could not clear the completed cloud-restore marker:", error?.message || error);
  }
}

async function prepareAccountWorkspace(user, session = getVerifiedAuthSession(user)) {
  assertAuthSessionCurrent(session);
  const accountId = String(user?.id || "");
  if (!accountId) throw new Error("The signed-in account has no stable local workspace ID.");

  const activeOwner = await getSyncState("activeAccount");
  const hasLocalData = await hasCurrentWorkspaceData();
  const pendingCloudRestore = getPendingCloudRestoreAccount() === accountId;
  let claimCurrentWorkspace = false;
  let restoreCloud = pendingCloudRestore;

  if (activeOwner && String(activeOwner) !== accountId) {
    const confirmed = await dialog.confirm(
      `This browser is currently using data linked to another Google account.

Switch to ${user.email || user.name || "this account"}? The other account's data will stay saved separately on this device and will not be mixed with this account.`,
      "Switch account",
      "primary",
      "Stay with current account"
    );
    if (!confirmed) {
      await signOutAfterWorkspaceDeclined();
      toast("Stayed in the current workspace. Sign in again when you're ready to switch accounts.");
      return false;
    }
  } else if (!activeOwner && hasLocalData && !pendingCloudRestore) {
    const accountLabel = user.email || user.name || "this account";
    const choice = await dialog.choose({
      title: "Choose your data",
      description: "This device already has NeuroNet data that isn't linked to your Google account. Choose whether to link this existing workspace to your account, replace it with the data saved in the cloud, or leave it separate and continue locally.",
      options: [
        { value: "use-local", label: "Link browser data", primary: true },
        { value: "use-cloud", label: "Restore cloud data" },
        { value: "local-only", label: "Stay local" }
      ]
    });

    if (choice === "local-only") {
      await signOutAfterWorkspaceDeclined();
      toast("Your local workspace was left untouched.");
      return false;
    }

    if (choice === "use-cloud") {
      const confirmed = await dialog.confirm(
        `Replace this device's synced study data with the copy in ${accountLabel}?

Unsynced changes and sync conflicts in this account workspace will be lost from this device. Journals and other device-only data will stay. Your separate, unlinked workspace and the cloud copy will not be changed.`,
        "Replace with cloud data",
        "danger",
        "Cancel"
      );
      if (!confirmed) {
        await signOutAfterWorkspaceDeclined();
        toast("No data was changed. Your local workspace remains untouched.");
        return false;
      }
      restoreCloud = true;
      markPendingCloudRestore(accountId);
    } else {
      claimCurrentWorkspace = true;
    }
  }

  // A cloud restore is deliberately resumed before normal sync. The marker is
  // persisted before switching databases, so a restart cannot accidentally
  // upload the unlinked local dataset after the user chose the cloud copy.
  if (restoreCloud && !pendingCloudRestore) {
    markPendingCloudRestore(accountId);
  }

  assertAuthSessionCurrent(session);
  const result = await switchDBToAccount(accountId, {
    claimCurrentWorkspace,
    assertSessionCurrent: () => assertAuthSessionCurrent(session)
  });
  if (result.changed) {
    // The old profile was browser-global, so it has no trustworthy owner by
    // itself. Only move it when this user explicitly chose to link an
    // unowned local workspace; never attach it during a cloud restore or an
    // automatic switch from another account's owned workspace.
    if (!activeOwner && claimCurrentWorkspace && result.migrated) {
      try {
        const rawProfile = window.localStorage.getItem("neuronet:userLearningProfile");
        if (rawProfile) {
          const legacyProfile = JSON.parse(rawProfile);
          if (!legacyProfile || typeof legacyProfile !== "object" || Array.isArray(legacyProfile)) {
            throw new Error("The legacy profile is not a valid object.");
          }
          if (!await getLearnerProfile()) {
            await saveLearnerProfile(legacyProfile);
          }
          window.localStorage.removeItem("neuronet:userLearningProfile");
        }
      } catch (error) {
        // Keep the device-local source intact if ownership or persistence is
        // uncertain. The newly linked account uses its own safe profile.
        console.warn("[MEMORY] Legacy learner profile was preserved but not migrated:", error.message);
      }
    }
    // Rebuild all UI modules against the newly opened database. A pending cloud
    // restore is completed on the next startup before ordinary sync is allowed.
    window.location.reload();
    return null;
  }

  if (restoreCloud) {
    await restoreCloudToDevice(user);
    clearPendingCloudRestore(accountId);
    // Rebuild views only after the authoritative snapshot has been applied.
    window.location.reload();
    return null;
  }

  return true;
}


async function registerCurrentDevice(user, session = getVerifiedAuthSession(user)) {
  const accountId = String(user.id);
  assertAuthSessionCurrent(session);
  let mode = getDeviceMode(accountId);
  const deviceId = getOrCreateDeviceId();

  const register = async (nextMode = null) => {
    const response = await fetch(`${BACKEND}/api/devices/register`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }, session.token),
      credentials: "omit",
      cache: "no-store",
      body: JSON.stringify({ deviceId, ...(nextMode ? { mode: nextMode } : {}) })
    });
    assertAuthSessionCurrent(session);
    const data = await response.json().catch(() => ({}));
    assertAuthSessionCurrent(session);
    if (!response.ok) throw new Error(data.error || `Device registration failed (HTTP ${response.status}).`);
    return data;
  };

  try {
    const registered = await register(mode);
    mode = mode || registered.device?.mode || null;
  } catch (error) {
    assertAuthSessionCurrent(session);
    console.warn("[DEVICE] Server registration unavailable; retaining local trust preference:", error.message);
  }

  if (!mode) {
    mode = await dialog.choose({
      title: "Set up this device",
      description: "Choose how NeuroNet should handle this account's local data on this computer.",
      details: [
        {
          title: "Personal device",
          description: "Keeps this account's workspace on this computer after you sign out."
        },
        {
          title: "Guest workstation",
          description: "On sign-out, NeuroNet attempts a final sync, then deletes this account's local database. Journals and anything that did not sync are deleted too."
        }
      ],
      note: "A school or device administrator may still monitor an active session.",
      options: [
        { value: "personal", label: "Personal device", icon: "fa-house-laptop", primary: true },
        { value: "guest", label: "Guest workstation", icon: "fa-users" }
      ]
    });
  }

  assertAuthSessionCurrent(session);
  setDeviceMode(accountId, mode);
  window.neuronetDeviceMode = mode;

  // Re-register with the selected mode. If the service is temporarily down,
  // the local preference still governs this browser and will be sent next time.
  try {
    await register(mode);
  } catch (error) {
    assertAuthSessionCurrent(session);
    console.warn("[DEVICE] Trust preference is saved locally and will retry registration later:", error.message);
  }
  return mode;
}

async function activateAuthenticatedAccount() {
  if (!USE_AUTH) return;
  const pendingRestoreAccount = getPendingCloudRestoreAccount();
  const user = await fetchUser();
  if (!user) {
    if (pendingRestoreAccount) {
      const needsSignIn = !getAuthToken();
      showPendingCloudRestoreRecovery(
        "A cloud restore is waiting to resume, but NeuroNet could not verify the signed-in account. " +
          (needsSignIn ? "Sign in again to continue." : "Check your connection and retry."),
        needsSignIn ? "Sign in to resume" : "Retry restore",
        needsSignIn ? () => startGoogleLogin() : () => window.location.reload()
      );
    }
    return;
  }
  if (pendingRestoreAccount && pendingRestoreAccount !== String(user.id)) {
    showPendingCloudRestoreRecovery(
      "A cloud restore is pending for a different Google account. Sign in with the account that originally chose Restore cloud data.",
      "Switch Google account",
      () => { clearAuthToken(); startGoogleLogin(); }
    );
    return;
  }
  const accountId = String(user.id);

  const session = getVerifiedAuthSession(user);
  try {
    const workspaceReady = await prepareAccountWorkspace(user, session);
    assertAuthSessionCurrent(session);
    if (workspaceReady !== true) return;

    await registerCurrentDevice(user, session);
    assertAuthSessionCurrent(session);
    window.neuronetAccountReady = true;
    if (USE_CLOUD_SYNC) {
      const initialSync = await syncAfterLogin();
      window.neuronetInitialSyncSucceeded = initialSync !== null;
    } else {
      window.neuronetInitialSyncSucceeded = true;
    }
  } catch (error) {
    window.neuronetAccountReady = false;
    if (getAuthToken() !== session.token) return;
    console.error("[ACCOUNT] Workspace activation failed:", error);
    if (getPendingCloudRestoreAccount() === accountId) {
      showPendingCloudRestoreRecovery("Cloud restore could not finish: " + (error?.message || "unknown error"));
    } else {
      toast(`Account workspace could not be opened: ${error?.message || "unknown error"}`);
    }
  }
}

function startGoogleLogin() {
  if (isDemoWorkspaceActive()) { toast("Exit the sample workspace before changing Google accounts."); return; }
  if (!USE_AUTH) return;
  startGoogleOAuthLogin({
    onError: (message) => dialog.alert(message)
  });
}

function setActiveTool(toolName) {
  systemMessages?.syncScope();
  const wrappers = document.querySelectorAll(".tool-btn-wrapper");
  wrappers.forEach(w => w.classList.remove("active"));
  const activeWrapper = document.querySelector(`.tool-btn-wrapper[data-tool="${toolName}"]`);
  if (activeWrapper) activeWrapper.classList.add("active");
  document.dispatchEvent(new CustomEvent("neuronet-tool-changed", { detail: { tool: toolName || "" } }));
}

async function loadTool(toolName, context = {}) {
  if (!context.subject && context.subjectId) {
    const record = (await readSubjects()).find((subject) => subject.id === context.subjectId);
    if (record) context = { ...context, subject: record.key, subjectLabel: record.name, subjectLevel: record.level };
  }
  flushBoundaryCache();
  // Tear down the tool that is being replaced. Analysis was the only tool
  // whose cleanup ever ran, so Mindmap and Memory could leave document/window
  // listeners behind after a switch.
  const previousCleanup = {
    analysis: window.__neuronetAnalysisCleanup,
    memory: window.__neuronetMemoryCleanup,
    exam: window.__neuronetExamQuestionCleanup,
    scheduler: window.__neuronetSchedulerCleanup,
    mindmap: window.__neuronetMindmapCleanup,
    timer: window.__neuronetTimerCleanup,
    journal: window.__neuronetJournalCleanup,
    observatory: window.__neuronetObservatoryCleanup
  }[currentToolName];
  if (typeof previousCleanup === "function") {
    previousCleanup();
  }

  if (currentToolName && currentToolName !== toolName) previousToolName = currentToolName;
  currentToolName = toolName;
  currentSubject = context.subject || null;
  currentSubjectId = context.subjectId || (currentSubject ? (await readSubjects()).find((s) => s.key === currentSubject)?.id : null) || null;
  setActiveTool(toolName);
  // Keep the shell's subject pills in sync when a tool is opened with an
  // explicit subject. Without this, Memory could silently scope to Macbeth
  // while the sidebar still showed "All".
  await renderSidebarSubjects();
  logActivity(context.subject || currentSubject, toolName, { ...context, subjectId: currentSubjectId });

  const tool = tools[toolName];
  toolContainer.innerHTML = "";

  // Fetch and load tool
  fetch(`./tools/${tool.file}`).then(r => r.text()).then(html => {
    toolContainer.innerHTML = html;
    if (tool.init) tool.init(context);
    hideLaunchpad();
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeHierarchyPath(parts) {
  return (parts || []).map((part) => String(part || "").trim()).filter(Boolean);
}

function buildSection(path) {
  return path.slice(1).join(" > ");
}

function getNodeTimestamp(node) {
  return Number(node?.updatedAt || node?.createdAt || 0);
}

function isSourceNode(node) {
  return node?.type === "source" || node?.meta?.kind === "source";
}

function isAnalysisNode(node) {
  return node?.type === "analysis" || typeof node?.analysis === "string";
}

function parseTags(value) {
  return String(value || "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

async function removeNodeEverywhere(id) {
  const node = await getNode(id);

  // Cascade deletes + integrity cleanup
  if (node) {
    const nodeType = node.type || node?.meta?.kind || "";

    if (nodeType === "subject") {
      const subjectName = String(node.subject || node.title || "").trim();
      if (subjectName) {
        await deleteSubjectCascadeEverywhere(subjectName);
        return;
      }
    }

    if (nodeType === "source") {
      await deleteSourceCascadeEverywhere(node);
    }

    if (nodeType === "analysis") {
      await detachAnalysisFromQuotesAndCues(node);
    }
  }

  await deleteNode(id);

  // deleteNode() atomically records a tombstone in the local sync outbox.
}

async function removeQuoteEverywhere(id) {
  await deleteQuoteCascadeLocal(id);
  await deleteQuote(id);

  // deleteQuote() atomically records a tombstone in the local sync outbox.
}

function isEmptyAnalysisNode(node) {
  if (!node || node.type !== "analysis") return false;
  const analysisText = String(node.analysis || "").trim();
  const quoteRefs = Array.isArray(node.quoteRefs) ? node.quoteRefs.filter((r) => r && r.quoteId) : [];
  return analysisText.length === 0 && quoteRefs.length === 0;
}

async function detachAnalysisFromQuotesAndCues(analysisNode) {
  if (!analysisNode?.id) return;
  const analysisId = analysisNode.id;

  // Remove analysisId from any quote.meta.analysisNodeIds (fast enough for current scale)
  const allQuotes = await getAllQuotes();
  const now = Date.now();
  for (const quote of allQuotes || []) {
    const ids = Array.isArray(quote?.meta?.analysisNodeIds) ? quote.meta.analysisNodeIds : [];
    if (!ids.includes(analysisId)) continue;
    const nextIds = ids.filter((qid) => qid !== analysisId);
    await addQuote({
      ...quote,
      meta: {
        ...(quote.meta || {}),
        analysisNodeIds: nextIds
      },
      updatedAt: now
    });
  }

  // Clear analysisId on cues that were attached to this analysis (keep cue if it still has a quoteId)
  const cues = await getCuesForAnalysis(analysisId);
  for (const cue of cues || []) {
    if (!cue?.id) continue;
    if (!cue.quoteId) {
      await removeCueEverywhere(cue.id);
      continue;
    }
    await updateCueLinks(cue.id, cue.quoteId, null);
  }
}

async function deleteQuoteCascadeLocal(quoteId) {
  if (!quoteId) return;

  // Remove quote reference from analysis nodes; delete emptied analyses.
  const analyses = await getAnalysesReferencingQuote(quoteId);
  const now = Date.now();
  for (const analysis of analyses || []) {
    if (!analysis?.id) continue;
    const nextRefs = (analysis.quoteRefs || []).filter((ref) => ref?.quoteId && ref.quoteId !== quoteId);
    const nextAnalysis = { ...analysis, quoteRefs: nextRefs, updatedAt: now };
    if (isEmptyAnalysisNode(nextAnalysis)) {
      await removeNodeEverywhere(analysis.id);
    } else {
      await addNode(nextAnalysis);
    }
  }

  // Delete cues for this quote (quote -> cues ownership)
  const cues = await getCuesForQuote(quoteId);
  for (const cue of cues || []) {
    if (!cue?.id) continue;
    await removeCueEverywhere(cue.id);
  }
}

async function deleteSourceCascadeEverywhere(sourceNode) {
  if (!sourceNode?.id) return;

  // Delete quotes that belong to this source.
  const allQuotes = await getAllQuotes();
  const linkedQuotes = (allQuotes || []).filter((q) => q?.link?.sourceId === sourceNode.id);
  for (const quote of linkedQuotes) {
    if (!quote?.id) continue;
    await removeQuoteEverywhere(quote.id);
  }
}

async function deleteSubjectCascadeEverywhere(subjectName) {
  const subject = String(subjectName || "").trim();
  if (!subject) return;

  // Delete nodes first to avoid expensive integrity updates while wiping the subject.
  const allNodes = await getAllNodes();
  const relatedNodes = (allNodes || []).filter((node) => {
    if (!node) return false;
    if (node.type === "subject" || node?.meta?.kind === "subject") {
      return String(node.subject || node.title || "").trim() === subject;
    }
    return node.subject === subject;
  });

  for (const node of relatedNodes) {
    if (!node?.id) continue;
    await deleteNode(node.id);
    // The local delete has already queued a cloud tombstone.
  }

  // Cards are the study source of truth, so remove them with the subject.
  await deleteCardsForDeck(subject);

  // Delete quotes (and their cues) for the subject.
  const subjectQuotes = await getQuotesForSubject(subject);
  for (const quote of subjectQuotes || []) {
    if (!quote?.id) continue;
    await removeQuoteEverywhere(quote.id);
  }

  // Safety: if any cues remain for the subject, delete them.
  const subjectCues = await getCuesForSubject(subject);
  for (const cue of subjectCues || []) {
    if (!cue?.id) continue;
    await removeCueEverywhere(cue.id);
  }
}

async function removeCueEverywhere(id) {
  await deleteCue(id);

  // deleteCue() atomically records a tombstone in the local sync outbox.
}

// ---- toast notifications ----
const activityToastRecords = new Map();

function removeActivityToast(key) {
  const rec = activityToastRecords.get(key);
  if (!rec) return;
  activityToastRecords.delete(key);
  if (rec.timer) clearTimeout(rec.timer);
  rec.el.classList.add("hide");
  setTimeout(() => rec.el.remove(), 320);
}

// Persistent, app-native activity toast. It deliberately reuses the scraper
// scratch-buffer language: a live green sweep while work is happening, then a
// completion fill and a short glow when it lands. The caller owns the message;
// this function only paints it, so the UI can never invent progress.
function activityToast(message, {
  key = "app-activity",
  detail = "",
  meta = "",
  hint = "",
  progress = null,
  tone = "loading",
  timeout = null
} = {}) {
  const root = document.getElementById("nnToastRoot");
  if (!root) return null;

  let rec = activityToastRecords.get(key);
  if (!rec || !rec.el.isConnected) {
    const el = document.createElement("div");
    el.className = "nn-toast nn-toast-activity";
    el.dataset.toastKey = key;
    el.innerHTML = `
      <div class="nn-toast-log">
        <span class="nn-toast-text"></span>
        <span class="nn-toast-detail"></span>
        <span class="nn-toast-meta"></span>
        <span class="nn-toast-hint"></span>
      </div>
    `;
    root.appendChild(el);
    rec = {
      el,
      text: el.querySelector(".nn-toast-text"),
      detail: el.querySelector(".nn-toast-detail"),
      meta: el.querySelector(".nn-toast-meta"),
      hint: el.querySelector(".nn-toast-hint"),
      tone: "",
      timer: null
    };
    activityToastRecords.set(key, rec);
  }

  if (rec.timer) {
    clearTimeout(rec.timer);
    rec.timer = null;
  }

  const nextTone = tone === "done" || tone === "error" ? tone : "loading";
  if (rec.tone !== nextTone) {
    rec.el.classList.remove("is-loading", "is-done", "is-error");
    void rec.el.offsetWidth; // restart the sweep/fill from frame zero
    rec.el.classList.add(`is-${nextTone}`);
    rec.tone = nextTone;
  }

  rec.el.setAttribute("role", nextTone === "error" ? "alert" : "status");
  rec.el.setAttribute("aria-live", nextTone === "error" ? "assertive" : "polite");
  rec.text.textContent = message;

  let progressLabel = "";
  if (progress && Number.isFinite(Number(progress.value)) && Number.isFinite(Number(progress.max)) && Number(progress.max) > 0) {
    const value = Math.max(0, Math.min(Number(progress.max), Number(progress.value)));
    progressLabel = `${Math.round(value)}/${Math.round(Number(progress.max))}`;
  }
  const detailText = [progressLabel, detail].filter(Boolean).join(" · ");
  rec.detail.textContent = detailText;
  rec.detail.hidden = !detailText;
  rec.meta.textContent = meta;
  rec.meta.hidden = !meta;
  rec.hint.textContent = hint;
  rec.hint.hidden = !hint;

  // Match the sweep to the visible copy: longer lines get a longer pass, so
  // the animation reads as deliberate intelligence rather than a hyper blur.
  const visualLength = String(message || "").length + Math.min(24, detailText.length);
  const sweep = Math.min(6.5, Math.max(2.4, 1.2 + visualLength * 0.045));
  const fill = Math.min(6, Math.max(2.4, sweep * 0.85));
  rec.el.style.setProperty("--nn-toast-sweep", `${sweep.toFixed(2)}s`);
  rec.el.style.setProperty("--nn-toast-fill", `${fill.toFixed(2)}s`);

  if (nextTone !== "loading") {
    // Keep the toast up long enough for the slower completion fill to actually
    // finish, then leave a beat of glow before dismissing. Otherwise a long
    // line's fill would be cut off mid-animation.
    const base = Number.isFinite(timeout) ? timeout : nextTone === "error" ? 9000 : 4200;
    const delay = nextTone === "done" ? Math.max(base, Math.round(fill * 1000) + 1800) : base;
    rec.timer = setTimeout(() => removeActivityToast(key), Math.max(0, delay));
  }

  return {
    update(nextMessage, opts = {}) {
      activityToast(nextMessage, { detail, meta, hint, progress, timeout, ...opts, key, tone: opts.tone || "loading" });
    },
    complete(nextMessage, opts = {}) {
      activityToast(nextMessage, { detail, meta, hint, progress, timeout, ...opts, key, tone: "done" });
    },
    fail(nextMessage, opts = {}) {
      activityToast(nextMessage, { detail, meta, hint, progress, timeout, ...opts, key, tone: "error" });
    },
    dismiss() {
      removeActivityToast(key);
    }
  };
}

function toast(message, { sticky = false, action = null, dismissAction = null } = {}) {
  const root = document.getElementById("nnToastRoot");
  if (!root) return;
  const el = document.createElement("div");
  el.className = "nn-toast";
  const text = document.createElement("span");
  text.textContent = message;
  el.appendChild(text);
  const addActionButton = (buttonAction) => {
    const btn = document.createElement("button");
    btn.className = "nn-toast-btn";
    btn.textContent = buttonAction.label;
    el.appendChild(btn);
    btn.addEventListener("click", (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      dismiss();
      if (buttonAction.onClick) buttonAction.onClick();
    });
  };
  if (action) addActionButton(action);
  if (dismissAction) addActionButton(dismissAction);
  const dismiss = () => {
    el.classList.add("hide");
    setTimeout(() => el.remove(), 320);
  };
  // Any toast can be tapped/clicked away. The action button keeps its own
  // click and dismisses explicitly, so guard against double handling.
  el.addEventListener("click", (e) => {
    if (e.target && e.target.closest && e.target.closest(".nn-toast-btn")) return;
    dismiss();
  });
  root.appendChild(el);
  if (!sticky) setTimeout(dismiss, 7000);
  return dismiss;
}

// ========== APPEARANCE / THEMES ==========
const THEME_KEY = "neuronet:theme";
const MODE_KEY = "neuronet:mode";
const NEURAL_KEY = "neuronet:neural";
const THEMES = [
  {
    id: "forest",
    name: "Forest",
    description: "Deep green · the original",
    chrome: { dark: "#0b1f17", light: "#f6f8f7" },
    swatches: {
      dark: ["#0b1f17", "#102b20", "#2cffb3", "#e6fff5"],
      light: ["#f6f8f7", "#e8efeb", "#0d8a61", "#13241d"]
    }
  },
  {
    id: "graphite",
    name: "Graphite",
    description: "Cool slate · quiet and neutral",
    chrome: { dark: "#0d1117", light: "#f5f7fa" },
    swatches: {
      dark: ["#0d1117", "#131a23", "#9ccaff", "#e9eff7"],
      light: ["#f5f7fa", "#e8edf4", "#256aa3", "#15202c"]
    }
  },
  {
    id: "midnight",
    name: "Midnight",
    description: "Ink blue · soft lavender light",
    chrome: { dark: "#0a1020", light: "#f6f5fb" },
    swatches: {
      dark: ["#0a1020", "#0f1830", "#b3a6ff", "#eeecff"],
      light: ["#f6f5fb", "#eae7f5", "#5b48c0", "#1b1730"]
    }
  },
  {
    id: "ember",
    name: "Ember",
    description: "Warm charcoal · amber light",
    chrome: { dark: "#1a1210", light: "#faf7f3" },
    swatches: {
      dark: ["#1a1210", "#241915", "#ffc27a", "#fff1e3"],
      light: ["#faf7f3", "#f1eae1", "#a8641b", "#2a2018"]
    }
  }
];

function getSavedThemeId() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (THEMES.some((theme) => theme.id === saved)) return saved;
  } catch { /* storage can be unavailable */ }
  return "graphite";
}

function getSavedMode() {
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved === "light" || saved === "dark") return saved;
    return THEMES.some((theme) => theme.id === localStorage.getItem(THEME_KEY)) ? "dark" : "light";
  } catch { /* storage can be unavailable */ }
  return "light";
}

function getSavedNeural() {
  try {
    const saved = localStorage.getItem(NEURAL_KEY);
    if (saved === "on" || saved === "off") return saved === "on";
    return THEMES.some((theme) => theme.id === localStorage.getItem(THEME_KEY));
  } catch { /* storage can be unavailable */ }
  return false;
}

function currentThemeId() {
  return document.documentElement.dataset.theme || "forest";
}

function currentMode() {
  return document.documentElement.dataset.mode === "light" ? "light" : "dark";
}

function syncThemeMeta(theme, mode) {
  const meta = document.getElementById("themeColorMeta");
  if (meta) meta.setAttribute("content", theme.chrome[mode]);
}

function markActiveTheme(themeId) {
  document.querySelectorAll("#themeGrid .theme-card").forEach((card) => {
    card.setAttribute("aria-checked", String(card.dataset.themeId === themeId));
  });
}

function applyTheme(themeId, { persist = true } = {}) {
  const theme = THEMES.find((item) => item.id === themeId) || THEMES[0];
  const root = document.documentElement;
  const mode = currentMode();

  if (theme.id === "forest") root.removeAttribute("data-theme");
  else root.dataset.theme = theme.id;

  syncThemeMeta(theme, mode);

  if (persist) {
    try { localStorage.setItem(THEME_KEY, theme.id); } catch { /* ignore */ }
  }

  markActiveTheme(theme.id);

  window.dispatchEvent(new CustomEvent("neuronet-theme-change", {
    detail: { id: theme.id, theme, mode }
  }));
  return theme;
}

function applyMode(mode, { persist = true } = {}) {
  const next = mode === "light" ? "light" : "dark";
  const root = document.documentElement;

  if (next === "light") root.dataset.mode = "light";
  else root.removeAttribute("data-mode");

  if (persist) {
    try { localStorage.setItem(MODE_KEY, next); } catch { /* ignore */ }
  }

  document.querySelectorAll("#modeToggle [data-mode]").forEach((button) => {
    button.setAttribute("aria-checked", String(button.dataset.mode === next));
  });

  const theme = THEMES.find((item) => item.id === currentThemeId()) || THEMES[0];
  syncThemeMeta(theme, next);
  renderThemeGrid();
  window.dispatchEvent(new CustomEvent("neuronet-theme-change", {
    detail: { id: theme.id, theme, mode: next }
  }));
}

function applyNeural(enabled, { persist = true } = {}) {
  const root = document.documentElement;
  if (enabled) root.removeAttribute("data-neural");
  else root.dataset.neural = "off";

  const toggle = document.getElementById("neuralToggle");
  if (toggle) toggle.checked = enabled;

  if (persist) {
    try { localStorage.setItem(NEURAL_KEY, enabled ? "on" : "off"); } catch { /* ignore */ }
  }

  window.dispatchEvent(new CustomEvent("neuronet-neural-change", {
    detail: { enabled }
  }));
}

function renderThemeGrid() {
  const grid = document.getElementById("themeGrid");
  if (!grid) return;
  const activeId = currentThemeId();
  const mode = currentMode();

  grid.innerHTML = THEMES.map((theme) => `
    <button type="button" class="theme-card" role="radio"
      aria-checked="${theme.id === activeId}" data-theme-id="${theme.id}">
      <span class="theme-swatches" aria-hidden="true">
        ${theme.swatches[mode].map((color) => `<span style="background:${color}"></span>`).join("")}
      </span>
      <span class="theme-card-body">
        <span class="theme-card-name">${theme.name}<i class="fa-solid fa-check" aria-hidden="true"></i></span>
        <span class="theme-card-desc">${theme.description}</span>
      </span>
    </button>`).join("");
}

function openThemeModal() {
  const modal = document.getElementById("themeModal");
  if (!modal) return;
  renderThemeGrid();
  modal.style.display = "flex";
  requestAnimationFrame(() => document.getElementById("themeModalClose")?.focus());
}

function closeThemeModal() {
  const modal = document.getElementById("themeModal");
  if (!modal) return;
  modal.style.display = "none";
  document.getElementById("themeBtn")?.focus();
}

// Stable fingerprint of a dataset (used to detect whether the user is on
// pristine demo data vs. a modified/own dataset).
function fingerprintDataset(nodes, quotes, cues) {
  const norm = (arr) => arr
    .map((o) => JSON.stringify(o))
    .sort()
    .join("|");
  const str = norm(nodes || []) + "||" + norm(quotes || []) + "||" + norm(cues || []);
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  }
  return h.toString(16);
}

async function currentFingerprint() {
  const [nodes, quotes, cues] = await Promise.all([getAllNodes(), getAllQuotes(), getAllCues()]);
  return fingerprintDataset(nodes, quotes, cues);
}

// Load the shipped demo dataset once per page session. `dataset` keeps the
// explicit `cards` array, so demo detection can compare card identity.
let demoDatasetPromise = null;
async function loadDemoDataset() {
  if (!demoDatasetPromise) {
    demoDatasetPromise = (async () => {
      try {
        const res = await fetch("demo-data.json", { cache: "no-store" });
        if (!res.ok) return null;
        return assertCurrentDataset(await res.json());
      } catch (e) {
        return null;
      }
    })();
  }
  return demoDatasetPromise;
}

async function fetchDemoPayload() {
  const res = await fetch("demo-data.json", { cache: "no-store" });
  if (!res.ok) throw new Error("Demo data not found");
  return assertCurrentDataset(await res.json());
}

async function exportDatabaseJson() {
  const [nodes, quotes, cues, cards, heaps, decks, subjects, topics, topicRevisionEvents, tasks, commitments, journals, learnerProfiles, learningEvidence, examQuestions, examQuestionAttempts, examQuestionMarkingRevisions, learningSessions, schedulerPlanRevisions, assessments, errorLogEntries] = await Promise.all([
    getAllNodes(),
    getAllQuotes(),
    getAllCues(),
    getAllCards(),
    getAllHeaps(),
    getAllDecks(),
    getAllSubjects(),
    getAllTopics(),
    getAllTopicRevisionEvents(),
    getAllTasks(),
    getAllCommitments(),
    getAllJournals(),
    getAllLearnerProfiles(),
    getAllLearningEvidence(),
    getAllExamQuestions(),
    getAllExamQuestionAttempts(),
    getAllExamQuestionMarkingRevisions(),
    getAllLearningSessions(),
    getAllSchedulerPlanRevisions(),
    getAllAssessments(),
    getAllErrorLogEntries()
  ]);
  const payload = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    nodes,
    quotes,
    cues,
    cards,
    heaps,
    decks,
    subjects,
    topics,
    topicRevisionEvents,
    tasks,
    commitments,
    // STUB: personal reflections, exported so they survive the move to
    // PC/file-based storage. Never sent to the cloud sync.
    journals,
    learnerProfiles,
    learningEvidence,
    examQuestions,
    examQuestionAttempts,
    examQuestionMarkingRevisions,
    learningSessions,
    schedulerPlanRevisions,
    assessments,
    errorLogEntries
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `neuronet-export-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

async function importDatabaseJson(file) {
  const text = await file.text();
  const payload = JSON.parse(text);
  await importPayload(payload);
}

// The tag store is a derived index, not the source of truth. Keep it in sync
// with nodes, quotes, and cards so backups and old databases cannot inherit
// stale tags. Card tags are included because cards are first-class.
function collectTagTitles({ nodes = [], quotes = [], cards = [] } = {}) {
  const titles = new Map();
  const collect = (tags) => {
    for (const tag of tags || []) {
      const value = String(tag || "").trim();
      if (!value) continue;
      const key = value.toLowerCase();
      if (!titles.has(key)) titles.set(key, value);
    }
  };
  for (const node of nodes) collect(node?.tags);
  for (const quote of quotes) collect(quote?.tags);
  for (const card of cards) collect(card?.tags);
  return titles;
}

async function rebuildTagStoreFromData(data = {}) {
  await clearTags();
  for (const title of collectTagTitles(data).values()) {
    await addTag({ title, subject: "" });
  }
}

// Startup self-heal for old databases: rebuild the derived tag index only
// when it disagrees with the records, so orphaned tags cannot linger.
async function syncTagStoreFromData(data = {}) {
  const existing = await getAllTags();
  const expected = collectTagTitles(data);
  const current = new Set(
    existing
      .map((tag) => String(tag?.title || "").trim().toLowerCase())
      .filter(Boolean)
  );
  if (
    expected.size === current.size
    && [...expected.keys()].every((key) => current.has(key))
  ) return;
  await rebuildTagStoreFromData(data);
}

async function importPayload(payload) {
  // The JSON is owner-editable, but it must already use the current schema.
  // Old exports are rejected with a version error instead of being rewritten.
  const dataset = assertCurrentDataset(payload);

  const nodes = dataset.nodes;
  const quotes = dataset.quotes;
  const cues = dataset.cues;
  const cards = dataset.cards;
  const heaps = dataset.heaps;
  const decks = dataset.decks;
  const topics = dataset.topics || [];
  const topicRevisionEvents = dataset.topicRevisionEvents || [];
  const tasks = dataset.tasks;
  const commitments = dataset.commitments;
  const journals = dataset.journals || [];
  const learnerProfiles = dataset.learnerProfiles || [];
  const learningEvidence = dataset.learningEvidence || [];
  const examQuestions = dataset.examQuestions || [];
  const examQuestionAttempts = dataset.examQuestionAttempts || [];
  const examQuestionMarkingRevisions = dataset.examQuestionMarkingRevisions || [];
  const learningSessions = dataset.learningSessions || [];
  const schedulerPlanRevisions = dataset.schedulerPlanRevisions || [];
  const assessments = dataset.assessments || [];
  const errorLogEntries = dataset.errorLogEntries || [];

  await clearNodes();
  await clearQuotes();
  await clearCues();
  await clearCards();
  await clearTags();
  await clearHeaps();
  await clearDecks();
  await clearTasks();
  await clearCommitments();
  await clearTopicData();
  await clearJournals();
  await clearSubjects();
  await addSubjects(dataset.subjects || []);
  await addNodes(nodes);
  await addQuotes(quotes);
  await addCues(cues);
  await addDecks(decks);
  await replaceTopicData({ topics, revisionEvents: topicRevisionEvents });
  // Card Topic references are validated on write, so their owning subjects
  // and Topics must exist before the imported cards are restored.
  await addCards(cards);
  await addHeaps(heaps);
  await addTasks(tasks);
  await addCommitments(commitments);
  await addJournals(journals);
  await replaceLearnerProfiles(learnerProfiles);
  await replaceLearningEvidence(learningEvidence);
  await replaceExamQuestionData({
    questions: examQuestions,
    attempts: examQuestionAttempts,
    markingRevisions: examQuestionMarkingRevisions
  });
  await replaceErrorLogEntries(errorLogEntries);
  await replaceLearningSessions(learningSessions);
  await replaceSchedulerPlanRevisions(schedulerPlanRevisions);
  await ensureSubjectIdentity();
  await replaceAssessmentData({ assessments });
  await ensureDeckMembership();
  // Rebuild the derived tag index from the final imported records. This also
  // removes stale tags from the DB the import replaced.
  const [finalNodes, finalQuotes, finalCards] = await Promise.all([
    getAllNodes(),
    getAllQuotes(),
    getAllCards()
  ]);
  await rebuildTagStoreFromData({
    nodes: finalNodes,
    quotes: finalQuotes,
    cards: finalCards
  });

  // Imported records and deletions have already been coalesced into the
  // IndexedDB outbox. The normal sync path will merge them with cloud state.

  // Refresh global launchpad with fresh data
  await renderDashboard();

  // Notify tools that DB has changed so they can refresh
  document.dispatchEvent(new Event("db-change"));

  if (currentToolName) {
    await loadTool(currentToolName);
  }
}

// ========== DEMO DATA & DELETE DATA ==========

async function importDemoData() {
  const [cur, cards] = await Promise.all([currentFingerprint(), getAllCards()]);
  const empty = cur === fingerprintDataset([], [], []) && (cards || []).length === 0;
  if (!empty) {
    const ok = await dialog.confirm(
      "Importing demo data will overwrite YOUR current NeuroNet database. Continue?",
      "Import demo",
      "danger"
    );
    if (!ok) return;
  }
  try {
    const payload = await fetchDemoPayload();
    await importPayload(payload);
    toast("Demo data imported. Explore the launchpad or click a tool.");
  } catch (error) {
    console.error("Demo import failed", error);
    dialog.alert(`Could not load demo data: ${error?.message || "it may not be deployed yet."}`);
  }
}

async function deleteAllData() {
  const [
    nodes, quotes, cues, cards, heaps, decks, subjects, topics, topicRevisionEvents,
    tasks, commitments, journals, learnerProfiles, learningEvidence,
    examQuestions, examQuestionAttempts, examQuestionMarkingRevisions,
    learningSessions, schedulerPlanRevisions, assessments, errorLogEntries
  ] = await Promise.all([
    getAllNodes(),
    getAllQuotes(),
    getAllCues(),
    getAllCards(),
    getAllHeaps(),
    getAllDecks(),
    getAllSubjects(),
    getAllTopics(),
    getAllTopicRevisionEvents(),
    getAllTasks(),
    getAllCommitments(),
    getAllJournals(),
    getAllLearnerProfiles(),
    getAllLearningEvidence(),
    getAllExamQuestions(),
    getAllExamQuestionAttempts(),
    getAllExamQuestionMarkingRevisions(),
    getAllLearningSessions(),
    getAllSchedulerPlanRevisions(),
    getAllAssessments(),
    getAllErrorLogEntries()
  ]);
  const isDemo = await isOnDemoData({
    nodes, quotes, cues, cards, heaps, decks, subjects, topics, topicRevisionEvents,
    tasks, commitments, journals, learnerProfiles, learningEvidence,
    examQuestions, examQuestionAttempts, examQuestionMarkingRevisions,
    learningSessions, schedulerPlanRevisions, assessments, errorLogEntries
  });

  // Easy path: pristine demo data, fully recoverable via re-import.
  if (isDemo) {
    const ok = await dialog.confirm(
      "This is demo data — safe to remove and you can re-import it anytime. This clears activity history in this workspace but keeps your device-wide Timer state and history.\n\nDelete demo data?",
      "Delete demo data",
      "danger"
    );
    if (!ok) return;
    await wipeDatabase();
    toast("Demo data removed. Use “Import Demo Data” in your profile to get it back.");
    return;
  }

  // Modified / user data: full caution flow.
  const gate = await dialog.confirm(
    "Delete all learning data in the active workspace? This removes every subject, topic and topic-revision record, source, analysis, quote, cue, card, Memory or exam-practice mistake, adaptive learner profile, Exam Question bank, immutable attempts and marking corrections, past paper, task, assessment-calendar entry, journal entry and local activity history and insights from this workspace, plus device-wide Timer state/history from this browser. Other saved workspaces, pinned-tool preferences and your account sign-in are preserved; cloud-only records not present in this workspace are not erased. This is a danger zone.\n\nContinue?",
    "Continue to delete",
    "danger"
  );
  if (!gate) return;

  // Optional backup — never forced.
  const makeBackup = await dialog.confirm(
    "Back up this workspace's data first as a .json file? Recommended, optional.\n\nChoose whether to download a backup before deleting.\n\nYes = download backup now.  No = skip (delete without backup).",
    "Yes, back up",
    "primary",
    "No"
  );
  if (makeBackup) {
    await exportDatabaseJson();
    await dialog.alert(
      "Backup downloaded.\n\nKeep your .json data file safe — you can re-import it into NeuroNet anytime (profile → Import JSON Data)."
    );
  }

  const finalOk = await dialog.confirm(
    "FINAL WARNING: This permanently deletes the listed learning data from the active workspace on this browser. Other saved workspaces and pinned-tool preferences remain; cloud-only records not present here are preserved. There is no undo.\n\nProceed to delete?",
    "Delete all data",
    "danger"
  );
  if (!finalOk) return;

  // Real typed double-check ("danger zone").
  const typeOk = await dialog.prompt(
    "This is the danger area. Type the word DELETE to permanently erase this workspace's learning data, or Cancel to keep everything.",
    ""
  );
  if (typeOk == null || String(typeOk).trim().toUpperCase() !== "DELETE") {
    await dialog.alert("Deletion cancelled — nothing was deleted.");
    return;
  }

  await wipeDatabase({ clearDeviceTimerData: true });
  toast("Workspace learning data deleted. Saved preferences remain.");
}

async function isOnDemoData(current = {}) {
  const dataset = await loadDemoDataset();
  if (!dataset) return false;
  return isPristineDemoDataset(current, dataset);
}

async function wipeDatabase({ clearDeviceTimerData = false } = {}) {
  // Optional diagnostics used by the browser acceptance test only.
  window.__neuronetTestHooks?.onWorkspaceWipe?.({
    clearDeviceTimerData: Boolean(clearDeviceTimerData),
    timerStoreMatchesGlobal: timerStore === window.__neuronetTimerStore,
    hasClearMethod: typeof timerStore?.clearData === "function"
  });
  const clearStep = async (name, operation) => {
    try {
      await operation();
      window.__neuronetTestHooks?.onWorkspaceWipeStep?.(name);
    } catch (error) {
      window.__neuronetTestHooks?.onWorkspaceWipeStepError?.({
        name,
        message: String(error?.message || error)
      });
      throw error;
    }
  };
  await clearStep("nodes", clearNodes);
  await clearStep("quotes", clearQuotes);
  await clearStep("cues", clearCues);
  await clearStep("cards", clearCards);
  await clearStep("tags", clearTags);
  await clearStep("heaps", clearHeaps);
  await clearStep("decks", clearDecks);
  await clearStep("subjects", clearSubjects);
  await clearStep("tasks", clearTasks);
  await clearStep("commitments", clearCommitments);
  await clearStep("topics", clearTopicData);
  await clearStep("learningEvidence", clearLearningEvidence);
  await clearStep("learnerProfiles", clearLearnerProfiles);
  await clearStep("learningSessions", clearLearningSessions);
  await clearStep("examQuestions", clearExamQuestionData);
  await clearStep("schedulerPlanRevisions", clearSchedulerPlanRevisions);
  await clearStep("assessments", clearAssessments);
  await clearStep("errorLog", clearErrorLogEntries);
  // STUB: journals live in IndexedDB now; the PC/file-system migration will
  // need its own wipe path. Clearing them here keeps "delete all data" honest.
  await clearStep("journals", clearJournals);
  // Activity history is local-only and supports workspace activity summaries;
  // it must not survive deletion of the workspace that owns those events.
  await clearStep("activityEvents", clearActivityEvents);
  // Timer state/history is device-wide localStorage, not workspace data.
  // Preserve it when removing only the re-importable demo dataset.
  window.__neuronetTestHooks?.onBeforeTimerClear?.({
    clearDeviceTimerData: Boolean(clearDeviceTimerData),
    timerStoreMatchesGlobal: timerStore === window.__neuronetTimerStore
  });
  if (clearDeviceTimerData) timerStore.clearData();
  // Local clear operations queue deletion tombstones. Any cloud-only records
  // are preserved rather than being silently erased by a device-local wipe.
  await renderDashboard();
  document.dispatchEvent(new Event("db-change"));
  if (currentToolName) await loadTool(currentToolName);
}

// ========== LAUNCHPAD SHOW/HIDE ==========

// Leave the Timer tool without choosing a different tool explicitly. The dock
// takes over, and the previous tool is restored when there is one.
function minimiseCurrentTool() {
  const target = previousToolName && tools[previousToolName] ? previousToolName : "";
  if (target) {
    loadTool(target);
    return;
  }
  currentToolName = "";
  currentSubject = null;
  previousToolName = "";
  setActiveTool("");
  showLaunchpad();
  renderSidebarSubjects();
}

function showLaunchpad() {
  const tc = document.getElementById("toolContainer");
  const launchpad = document.getElementById("globalLaunchpad");
  if (!launchpad) return;

  if (tc) {
    tc.classList.add("exiting");
    setTimeout(() => {
      // A quick action can open a tool while the launchpad is still exiting.
      // Do not wipe that freshly loaded tool when this timer fires.
      if (currentToolName) {
        tc.classList.remove("exiting");
        return;
      }
      tc.style.display = "none";
      tc.classList.remove("exiting");
      tc.innerHTML = "";
    }, 350);
  }

  launchpad.style.display = "flex";
  launchpad.classList.add("entering");
  void launchpad.offsetWidth;
  launchpad.classList.remove("entering");
  launchpad.classList.add("entered");
}

function hideLaunchpad() {
  const tc = document.getElementById("toolContainer");
  const launchpad = document.getElementById("globalLaunchpad");
  if (!launchpad) return;

  launchpad.classList.add("exiting");
  launchpad.classList.remove("entered");
  setTimeout(() => {
    launchpad.style.display = "none";
    launchpad.classList.remove("exiting");
  }, 350);

  if (tc) {
    tc.style.display = "block";
    tc.classList.add("entering");
    void tc.offsetWidth;
    tc.classList.remove("entering");
    tc.classList.add("entered");
  }
}

function openTool(toolName, context = {}) {
  if (currentToolName === "exam") window.__neuronetExamQuestionCleanup?.();
  flushBoundaryCache();
  if (currentToolName && currentToolName !== toolName) previousToolName = currentToolName;
  currentToolName = toolName;
  currentSubject = context.subject || null;
  currentSubjectId = context.subjectId || null;
  setActiveTool(toolName);
  const tool = tools[toolName];
  toolContainer.innerHTML = "";
  fetch(`./tools/${tool.file}`).then(r => r.text()).then(html => {
    toolContainer.innerHTML = html;
    if (tool.init) tool.init(context);
    hideLaunchpad();
  });
}

// ========== ACTIVITY TRACKING (localStorage) ==========

const ACTIVITY_KEY = "nn-last-activity";
const SESSIONS_KEY = "nn-study-sessions";
const SESSION_STARTED_KEY = "nn-session-started-at";
const NEXT_SESSION_FOCUS_KEY = "nn-next-session-focus";

function beginLocalSession() {
  try {
    const saved = Number(localStorage.getItem(SESSION_STARTED_KEY));
    if (Number.isFinite(saved) && saved > 0 && saved <= Date.now()) return saved;
  } catch {}
  const startedAt = Date.now();
  try { localStorage.setItem(SESSION_STARTED_KEY, String(startedAt)); } catch {}
  return startedAt;
}

function readLocalSessionStart() {
  try {
    const saved = Number(localStorage.getItem(SESSION_STARTED_KEY));
    if (Number.isFinite(saved) && saved > 0 && saved <= Date.now()) return saved;
  } catch {}
  return sessionStartedAt;
}

let sessionStartedAt = beginLocalSession();

function readNextSessionFocus() {
  try {
    const value = JSON.parse(localStorage.getItem(NEXT_SESSION_FOCUS_KEY) || "null");
    return value && typeof value.text === "string" ? value : null;
  } catch {
    return null;
  }
}

function logActivity(subject, toolName, details = {}) {
  if (isDemoWorkspaceActive()) return;
  try {
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify({
      subject, tool: toolName, timestamp: Date.now(),
      subjectId: details.subjectId || currentSubjectId || "",
      sourceId: details.sourceId || "",
      sourceTitle: details.sourceTitle || "",
      sourceMode: details.sourceMode || ""
    }));
    const sessions = JSON.parse(localStorage.getItem(SESSIONS_KEY) || "[]");
    const today = toDateKey();
    const lastSession = sessions[sessions.length - 1];
    if (!lastSession || lastSession.date !== today) {
      sessions.push({ date: today, subject, tool: toolName });
      if (sessions.length > 60) sessions.splice(0, sessions.length - 60);
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    }
  } catch {}
}

function getLastActivity() {
  try { return JSON.parse(localStorage.getItem(ACTIVITY_KEY) || "null"); } catch { return null; }
}

function getStudySessions() {
  try { return JSON.parse(localStorage.getItem(SESSIONS_KEY) || "[]"); } catch { return []; }
}

// ========== DASHBOARD RENDERERS ==========

function dashEmpty(msg) {
  return `<p class="dash-empty-note">${escapeHtml(msg)}</p>`;
}

async function renderQuickActions() {
  const last = getLastActivity();
  const resumeBtn = document.getElementById("dashResume");
  const resumeSub = document.getElementById("dashResumeSub");
  const studyBtn = document.getElementById("dashStudyNow");
  const studySub = document.getElementById("dashStudySub");

  // Analysis sources can be created before they have a subject. Keep those
  // sessions resumable by their source id instead of treating them as empty.
  const canResume = last && (last.subject || (last.tool === "analysis" && last.sourceId));
  if (canResume) {
    resumeBtn.disabled = false;
    const toolLabel = last.tool ? last.tool.charAt(0).toUpperCase() + last.tool.slice(1) : "Analysis";
    const subjectLabel = last.subject || "Unfiled source";
    resumeSub.textContent = last.sourceTitle
      ? `${subjectLabel} \u2192 ${last.sourceTitle}`
      : `${subjectLabel} \u2192 ${toolLabel}`;
    resumeBtn.onclick = () => {
      if (last.tool === "memory" || last.tool === "mindmap" || last.tool === "tracker") {
        loadTool(last.tool, { subject: last.subject, subjectId: last.subjectId || "" });
      } else {
        loadTool("analysis", {
          subject: last.subject,
          subjectId: last.subjectId || "",
          sourceId: last.sourceId || "",
          sourceMode: last.sourceMode || "reader"
        });
      }
    };
  } else {
    resumeBtn.disabled = true;
    resumeSub.textContent = "No recent activity";
    resumeBtn.onclick = null;
  }

  const subjects = await getSubjects();
  let bestSubject = null;
  let bestDue = 0;
  for (const s of subjects) {
    const [dueCards, dueA] = await Promise.all([
      getDueCardsForDeck(s.key, { limit: 999 }),
      getDueAnalysisNodesForSubject(s.key, { limit: 999 })
    ]);
    const total = dueCards.length + dueA.length;
    if (total > bestDue) { bestDue = total; bestSubject = s; }
  }
  if (bestSubject && bestDue > 0) {
    studyBtn.disabled = false;
    studySub.textContent = `${bestDue} card${bestDue !== 1 ? "s" : ""} due \u2014 ${bestSubject.name}${bestSubject.level ? ` (${bestSubject.level})` : ""}`;
    studyBtn.onclick = () => loadTool("memory", { subject: bestSubject.key, subjectId: bestSubject.id, subjectLabel: bestSubject.name, subjectLevel: bestSubject.level });
  } else {
    studyBtn.disabled = true;
    studySub.textContent = "No cards due";
    studyBtn.onclick = null;
  }

  const newSourceBtn = document.getElementById("dashNewSource");
  if (newSourceBtn) {
    let creatingSource = false;
    // The launchpad button must always be actionable after the dashboard has
    // rendered. Use an internal lock for duplicate clicks instead of leaving
    // the actual control stuck disabled if persistence or navigation fails.
    newSourceBtn.disabled = false;
    newSourceBtn.onclick = async () => {
      if (creatingSource) return;
      creatingSource = true;
      const id = crypto.randomUUID();
      try {
        // Empty launchpad drafts are buffers, not saved sources. Remove only
        // old records produced by the previous implementation, then let the
        // editor own the new draft until the user presses Save.
        const oldDrafts = (await getAllNodes()).filter((node) => (
          isSourceNode(node) &&
          !String(node.subject || "").trim() &&
          String(node.title || "").trim().toLowerCase() === "untitled source" &&
          !String(node.contentMarkdown || node.content || "").trim() &&
          !String(node.contentText || "").trim() &&
          (!node.contentHtml || node.contentHtml === "<p><br></p>")
        ));
        for (const draft of oldDrafts) await removeNodeEverywhere(draft.id);

        loadTool("analysis", {
          subject: "",
          sourceId: id,
          sourceMode: "editor",
          newSource: true
        });
      } catch (error) {
        console.error("Failed to create source:", error);
        toast("Could not create a new source");
      } finally {
        creatingSource = false;
        newSourceBtn.disabled = false;
      }
    };
  }

  const makeFlashcardsBtn = document.getElementById("dashMakeFlashcards");
  if (makeFlashcardsBtn) {
    makeFlashcardsBtn.onclick = () => {
      // Card-first: open Quick Add, not the multi-step deck builder.
      loadTool("memory", { subject: currentSubject || "", quickAdd: true })
        .catch((error) => console.error("Could not open Quick Add:", error));
    };
  }

  const reflectBtn = document.getElementById("dashReflect");
  if (reflectBtn) {
    reflectBtn.onclick = () => {
      // Always a fresh, quiet page — the point is to capture a thought, not to
      // review a log. STUB storage; the UI is ready for the file-system move.
      loadTool("journal", { fresh: true })
        .catch((error) => console.error("Could not open Journal:", error));
    };
  }
}

async function renderStudyStreak() {
  const sessions = getStudySessions();
  const msgEl = document.getElementById("dashStreakMsg");
  const daysEl = document.getElementById("dashStreakDays");
  if (!msgEl || !daysEl) return;

  // Activity dates are local YYYY-MM-DD keys. Compare them as dates rather
  // than as UTC instants so the streak agrees with Today near midnight.
  const studiedDates = new Set(
    sessions.map((session) => String(session?.date || "")).filter(Boolean)
  );
  const todayKey = toDateKey();
  const studiedToday = studiedDates.has(todayKey);

  let streak = 0;
  let cursor = studiedToday ? todayKey : addDays(todayKey, -1);
  while (cursor && studiedDates.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  if (studiedToday) {
    msgEl.textContent = streak > 1
      ? `${streak}-day streak`
      : "Day 1 of your streak";
  } else if (streak > 0) {
    msgEl.textContent = `Study today to keep a ${streak}-day streak`;
  } else {
    msgEl.textContent = "Start your streak today";
  }

  const dayLabels = ["M", "T", "W", "T", "F", "S", "S"];
  const startOfWeek = new Date(`${todayKey}T00:00:00`);
  const dayOfWeek = (startOfWeek.getDay() + 6) % 7;
  startOfWeek.setDate(startOfWeek.getDate() - dayOfWeek);

  const dots = daysEl.querySelectorAll(".dash-day");
  dots.forEach((dot, i) => {
    const d = new Date(startOfWeek);
    d.setDate(d.getDate() + i);
    const ds = toDateKey(d);
    dot.classList.toggle("studied", studiedDates.has(ds));
    dot.classList.toggle("today", ds === todayKey);
    dot.querySelector(".dash-day-label").textContent = dayLabels[i];
  });
}

const ETA_HISTORY_KEY = "neuronet:memoryEtaSessions";

function readEtaHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ETA_HISTORY_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function todayDateLabel(todayKey) {
  const date = new Date(`${todayKey}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Today";
  return `Today \u00b7 ${date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }).replace(",", "")}`;
}

function plural(count, singular, pluralForm = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

async function collectReviewRows(subjects, records) {
  const rows = [];
  for (const subject of subjects) {
    const [dueCards, dueAnalysis] = await Promise.all([
      getDueCardsForDeck(subject.key, { limit: 999 }),
      getDueAnalysisNodesForSubject(subject.key, { limit: 999 })
    ]);
    const cards = dueCards.length;
    const nodes = dueAnalysis.length;
    if (cards + nodes === 0) continue;
    rows.push({
      subject: subject.name,
      subjectId: subject.id || "",
      cards,
      nodes,
      estimatedMs: estimateCardsMs({ cards, records })
    });
  }
  return rows;
}

function todaySubjectLabel(record, subjectById, subjectByKey) {
  const subject = subjectById.get(record.subjectId) || subjectByKey.get(record.subject);
  if (!subject) return String(record.subject || "");
  return [subject.name, subject.level].filter(Boolean).join(" \u00b7 ");
}

function todayReviewRow(review, reviewSubjects, bestSubject, showTime) {
  const parts = [];
  if (reviewSubjects === 1 && bestSubject) {
    parts.push([bestSubject.name, bestSubject.level].filter(Boolean).join(" \u00b7 "));
  } else if (reviewSubjects > 1) {
    parts.push(`across ${plural(reviewSubjects, "subject")}`);
  }
  if (review.cards) parts.push(plural(review.cards, "card"));
  if (review.nodes) parts.push(plural(review.nodes, "analysis", "analyses"));
  if (showTime) parts.push(`~${Math.max(1, Math.round(review.estimatedMs / 60000))} min`);

  const subjectKey = bestSubject?.key || bestSubject?.subject || "";
  return `<div class="dash-today-row" role="listitem">
    <span class="dash-today-icon"><i class="fa-solid fa-brain" aria-hidden="true"></i></span>
    <div class="dash-today-info">
      <span class="dash-today-title">Memory review</span>
      <span class="dash-today-meta">${escapeHtml(parts.join(" \u00b7 "))}</span>
    </div>
    <div class="dash-today-actions">
      <button type="button" class="dash-today-btn primary" data-today-action="review"
        data-subject="${escapeHtml(subjectKey)}"
        data-subject-id="${escapeHtml(bestSubject?.id || "")}"
        data-subject-label="${escapeHtml(bestSubject?.name || "")}"
        data-subject-level="${escapeHtml(bestSubject?.level || "")}">Start</button>
    </div>
  </div>`;
}

function todayCommitmentRow(row, subjectLabel, todayKey) {
  const commitment = row.commitment;
  const done = row.status === "done";
  const entry = commitment.completions?.[todayKey] || {};
  const meta = [
    subjectLabel,
    done
      ? (entry.via === "memory" ? "Done \u00b7 credited from study" : "Done today")
      : formatCadence(commitment.recurrence)
  ].filter(Boolean).join(" \u00b7 ");
  const actions = done
    ? `<button type="button" class="dash-today-btn ghost" data-today-action="commitment-undo" data-commitment-id="${escapeHtml(commitment.id)}">Undo</button>`
    : `<button type="button" class="dash-today-btn primary" data-today-action="commitment-done" data-commitment-id="${escapeHtml(commitment.id)}">Done</button>
      <button type="button" class="dash-today-btn ghost" data-today-action="commitment-skip" data-commitment-id="${escapeHtml(commitment.id)}">Skip</button>`;
  return `<div class="dash-today-row${done ? " done" : ""}" role="listitem">
    <span class="dash-today-icon repeat"><i class="fa-solid ${done ? "fa-circle-check" : "fa-rotate"}" aria-hidden="true"></i></span>
    <div class="dash-today-info">
      <span class="dash-today-title">${escapeHtml(commitment.title)}</span>
      <span class="dash-today-meta">${escapeHtml(meta)}</span>
    </div>
    <div class="dash-today-actions">
      ${actions}
    </div>
  </div>`;
}

function todayTaskRow(task, subjectLabel, todayKey) {
  const meta = [subjectLabel, formatDueLabel(task.dueDate, todayKey)].filter(Boolean).join(" \u00b7 ");
  return `<div class="dash-today-row" role="listitem">
    <span class="dash-today-icon task"><i class="fa-solid fa-list-check" aria-hidden="true"></i></span>
    <div class="dash-today-info">
      <span class="dash-today-title">${escapeHtml(task.title)}</span>
      <span class="dash-today-meta">${escapeHtml(meta || "Due today")}</span>
    </div>
    <div class="dash-today-actions">
      <button type="button" class="dash-today-btn primary" data-today-action="task-done" data-task-id="${escapeHtml(task.id)}">Done</button>
    </div>
  </div>`;
}

// Read-only scan of every study item, used for the launchpad's signal line.
// It never changes what is due; it only says where weak material matters.
async function collectSignalSummary() {
  try {
    const [cards, quotes, nodes] = await Promise.all([getAllCards(), getAllQuotes(), getAllNodes()]);
    const analyses = (nodes || []).filter((node) => node?.type === "analysis");
    const byId = new Map();
    for (const record of [...(nodes || []), ...(quotes || []), ...(cards || [])]) {
      if (record?.id && !byId.has(record.id)) byId.set(record.id, record);
    }
    const ctx = {
      findById: (id) => byId.get(id),
      quotesForSource: (sourceId) => (quotes || []).filter((quote) => quote?.link?.sourceId === sourceId)
    };
    return summarizeSignals([...analyses, ...(quotes || []), ...(cards || [])], ctx);
  } catch (error) {
    console.warn("Signal summary skipped:", error);
    return null;
  }
}

function todayBonusMarkup(plan, todayKey, subjectLabelFor, signalSummary = null) {
  const overdue = plan.bonus.overdue.slice(0, 5);
  const sections = [];

  // Only show a call to action when something important is actually weak.
  // "Important" is 4-5 stars; "weak" is under 50% recall.
  if (signalSummary && signalSummary.weakImportant > 0) {
    const count = signalSummary.weakImportant;
    sections.push(`<details class="dash-today-bonus">
      <summary><span>${plural(count, "important item")} ${count === 1 ? "is" : "are"} weak</span><span class="dash-today-bonus-tag">signals</span></summary>
      <div class="dash-today-bonus-list">
        <div class="dash-today-bonus-row">
          <span class="dash-today-bonus-name">High-importance material under 50% recall</span>
          <span class="dash-today-bonus-meta">${plural(signalSummary.important, "important item")} tracked \u00b7 ${plural(signalSummary.weak, "weak item")} overall</span>
        </div>
      </div>
      <button type="button" class="dash-today-bonus-open" data-today-action="open-weak">Review weakest first</button>
    </details>`);
  }

  if (overdue.length) {
    const rows = overdue.map((task) => `<div class="dash-today-bonus-row">
      <span class="dash-today-bonus-name">${escapeHtml(task.title)}</span>
      <span class="dash-today-bonus-meta">${escapeHtml([
        subjectLabelFor(task),
        formatDueLabel(task.dueDate, todayKey)
      ].filter(Boolean).join(" \u00b7 "))}</span>
    </div>`).join("");
    const more = plan.bonus.overdue.length > overdue.length
      ? `<p class="dash-today-bonus-more">+${plan.bonus.overdue.length - overdue.length} more in Tasks</p>`
      : "";
    sections.push(`<details class="dash-today-bonus">
      <summary><span>${plural(plan.bonus.overdue.length, "overdue task")}</span><span class="dash-today-bonus-tag">bonus</span></summary>
      <div class="dash-today-bonus-list">${rows}${more}</div>
      <button type="button" class="dash-today-bonus-open" data-today-action="open-tasks">Open Tasks</button>
    </details>`);
  }

  if (plan.isMinimumDone && plan.bonus.upcoming.length) {
    const rows = plan.bonus.upcoming.map((task) => `<div class="dash-today-bonus-row">
      <span class="dash-today-bonus-name">${escapeHtml(task.title)}</span>
      <span class="dash-today-bonus-meta">${escapeHtml([
        subjectLabelFor(task),
        formatDueLabel(task.dueDate, todayKey)
      ].filter(Boolean).join(" \u00b7 "))}</span>
    </div>`).join("");
    sections.push(`<details class="dash-today-bonus">
      <summary><span>Coming up</span><span class="dash-today-bonus-tag">optional head start</span></summary>
      <div class="dash-today-bonus-list">${rows}</div>
      <button type="button" class="dash-today-bonus-open" data-today-action="open-tasks">Open Tasks</button>
    </details>`);
  }

  return sections.join("");
}

async function renderToday() {
  const list = document.getElementById("dashTodayList");
  if (!list) return;

  const titleEl = document.getElementById("dashTodayTitle");
  const summaryEl = document.getElementById("dashTodaySummary");
  const noteEl = document.getElementById("dashTodayNote");
  const bonusEl = document.getElementById("dashTodayBonus");
  const footEl = document.getElementById("dashTodayFoot");
  const todayKey = toDateKey();

  try {
    const subjects = await getSubjects();
    const [tasks, commitments] = await Promise.all([getAllTasks(), getAllCommitments()]);
    const records = readEtaHistory();
    const reviews = await collectReviewRows(subjects, records);
    const plan = buildDailyPlan({
      tasks,
      commitments,
      reviews,
      todayKey,
      upcomingLimit: 3
    });

    const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));
    const subjectByKey = new Map(subjects.map((subject) => [subject.key, subject]));
    const subjectLabelFor = (record) => todaySubjectLabel(record, subjectById, subjectByKey);

    const reviewRows = plan.required.reviews;
    const reviewCards = reviewRows.reduce((sum, row) => sum + row.cards, 0);
    const reviewNodes = reviewRows.reduce((sum, row) => sum + row.nodes, 0);
    const reviewSubjects = reviewRows.length;
    const bestReview = reviewRows.slice().sort((a, b) => (
      (b.cards + b.nodes) - (a.cards + a.nodes)
    ))[0];
    const bestSubject = bestReview
      ? subjectById.get(bestReview.subjectId) || subjectByKey.get(bestReview.subject)
      : null;
    const showReviewTime = records.length > 0 && reviewCards >= 3 && plan.estimatedReviewMs > 0;
    const reviewEstimate = reviewRows.length
      ? {
          cards: reviewCards,
          nodes: reviewNodes,
          estimatedMs: plan.estimatedReviewMs
        }
      : null;

    const dueCommitments = plan.required.commitments.filter((row) => row.status === "due");
    const doneCommitments = plan.required.commitments.filter((row) => row.status === "done");
    const dueTasks = plan.required.tasksDueToday.filter((row) => row.status === "due");
    const rowCount = (reviewRows.length ? 1 : 0) + dueCommitments.length + dueTasks.length;

    if (titleEl) titleEl.textContent = todayDateLabel(todayKey);

    if (summaryEl) {
      if (rowCount) {
        const parts = [plural(rowCount, "thing")];
        if (reviewCards) parts.push(plural(reviewCards, "card"));
        if (reviewNodes) parts.push(plural(reviewNodes, "analysis", "analyses"));
        if (showReviewTime) parts.push(`~${Math.max(1, Math.round(plan.estimatedReviewMs / 60000))} min`);
        summaryEl.textContent = parts.join(" \u00b7 ");
      } else if (plan.counts.required > 0) {
        summaryEl.textContent = "Minimum done \u00b7 you're clear for today";
      } else {
        summaryEl.textContent = "Nothing required today";
      }
    }

    const rows = [];
    if (reviewEstimate) {
      rows.push(todayReviewRow(reviewEstimate, reviewSubjects, bestSubject, showReviewTime));
    }
    for (const row of dueCommitments) {
      rows.push(todayCommitmentRow(row, subjectLabelFor(row.commitment), todayKey));
    }
    for (const row of dueTasks) {
      rows.push(todayTaskRow(row.task, subjectLabelFor(row.task), todayKey));
    }
    for (const row of doneCommitments) {
      rows.push(todayCommitmentRow(row, subjectLabelFor(row.commitment), todayKey));
    }

    if (rows.length) {
      list.innerHTML = rows.join("");
    } else if (plan.counts.required > 0) {
      list.innerHTML = `<div class="dash-today-state clear">
        <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
        <p>Minimum done</p>
        <span>You're clear for today. Anything else is a bonus.</span>
        <div class="dash-today-state-actions">
          <button type="button" class="dash-today-btn ghost" data-today-action="open-tasks">Open Tasks</button>
        </div>
      </div>`;
    } else {
      list.innerHTML = `<div class="dash-today-state">
        <i class="fa-solid fa-circle-dot" aria-hidden="true"></i>
        <p>Nothing required today</p>
        <span>Set a weekly revision habit, or add a task for later.</span>
        <div class="dash-today-state-actions">
          <button type="button" class="dash-today-btn primary" data-today-action="new-habit">Set a weekly habit</button>
          <button type="button" class="dash-today-btn ghost" data-today-action="new-task">Add a task</button>
        </div>
      </div>`;
    }

    if (noteEl) {
      const showOverload = plan.isOverloaded && reviewRows.length > 0;
      noteEl.hidden = !showOverload;
      if (showOverload) {
        const minutes = Math.max(1, Math.round(plan.estimatedReviewMs / 60000));
        noteEl.textContent = `That's a big review day \u2014 about ${minutes} min. Start with the reviews; the rest can keep.`;
      }
    }

    if (bonusEl) {
      const signalSummary = await collectSignalSummary();
      bonusEl.innerHTML = todayBonusMarkup(plan, todayKey, subjectLabelFor, signalSummary);
    }

    if (footEl) {
      if (plan.counts.cleared > 0) {
        const cleared = `${plural(plan.counts.cleared, "item")} cleared today.`;
        footEl.textContent = rowCount
          ? `${cleared} This is the minimum. Anything else is a bonus.`
          : `${cleared} Anything else is a bonus.`;
      } else if (rowCount) {
        footEl.textContent = "This is the minimum. Anything else is a bonus.";
      } else {
        footEl.textContent = "Add a repeat or a task to give the day a shape.";
      }
    }
  } catch (error) {
    console.error("Could not render today's plan:", error);
    if (summaryEl) summaryEl.textContent = "Could not load today's plan.";
    list.innerHTML = `<div class="dash-today-state">
      <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
      <p>Today's plan is unavailable</p>
      <span>Your data is still safe. Reopen the launchpad to try again.</span>
    </div>`;
  }
}

async function handleTodayAction(event) {
  const button = event.target.closest("[data-today-action]");
  if (!button) return;
  const action = button.dataset.todayAction;

  if (action === "review") {
    loadTool("memory", {
      subject: button.dataset.subject || "",
      subjectId: button.dataset.subjectId || "",
      subjectLabel: button.dataset.subjectLabel || "",
      subjectLevel: button.dataset.subjectLevel || ""
    });
    return;
  }
  if (action === "open-tasks") {
    loadTool("tasks");
    return;
  }
  if (action === "new-habit") {
    loadTool("tasks", { intent: "habit" });
    return;
  }
  if (action === "new-task") {
    loadTool("tasks", { intent: "task" });
    return;
  }
  if (action === "open-weak") {
    loadTool("mindmap", {
      subject: null,
      view: "grid",
      sort: "recall",
      sortDirection: "asc",
      signalFilter: "weak"
    });
    return;
  }

  button.disabled = true;
  try {
    if (action === "task-done") {
      const tasks = await getAllTasks();
      const task = tasks.find((item) => item.id === button.dataset.taskId);
      if (!task) return;
      await addTask({ ...task, done: true, completedAt: Date.now() });
      toast("Task done.");
    } else if (action === "commitment-done" || action === "commitment-skip") {
      const commitments = await getAllCommitments();
      const commitment = commitments.find((item) => item.id === button.dataset.commitmentId);
      if (!commitment) return;
      const updated = action === "commitment-done"
        ? completeOccurrence(commitment, toDateKey())
        : skipOccurrence(commitment, toDateKey());
      await addCommitment(updated);
      toast(action === "commitment-done" ? "Done for today." : "Skipped today.");
    } else if (action === "commitment-undo") {
      const commitments = await getAllCommitments();
      const commitment = commitments.find((item) => item.id === button.dataset.commitmentId);
      if (!commitment) return;
      await addCommitment(undoOccurrence(commitment, toDateKey()));
      toast("Marked not done.");
    } else {
      return;
    }
    await renderDashboard();
  } catch (error) {
    console.error("Today action failed:", error);
    button.disabled = false;
    toast("Could not update today's plan.", { sticky: true });
  }
}

// Memory emits this observer event when a session has done enough work. It
// never changes SRS state; it only credits a matching commitment for today.
async function handleStudyComplete(event) {
  const detail = event?.detail || {};
  try {
    const commitments = await getAllCommitments();
    const todayKey = toDateKey();
    const match = findAutoCreditCommitment(commitments, {
      todayKey,
      subject: detail.subject,
      subjectId: detail.subjectId
    });
    if (!match) return;

    await addCommitment(completeOccurrence(match, todayKey, { via: "memory" }));
    toast(`“${match.title}” done — credited from study.`, {
      action: {
        label: "Undo",
        onClick: async () => {
          try {
            const fresh = (await getAllCommitments()).find((item) => item.id === match.id);
            const entry = fresh?.completions?.[todayKey];
            if (!entry || entry.via !== "memory") {
              toast("That study credit is no longer there.");
              return;
            }
            await addCommitment(undoOccurrence(fresh, todayKey));
            toast("Study credit undone.");
            if (!currentToolName) await renderDashboard();
          } catch (error) {
            console.error("Could not undo study credit:", error);
            toast("Could not undo that credit.", { sticky: true });
          }
        }
      }
    });
    if (!currentToolName) await renderDashboard();
  } catch (error) {
    console.error("Could not credit today's commitment:", error);
  }
}

function timeAgo(ts) {
  const t = Number(ts || 0);
  if (!t) return "";
  const diff = Date.now() - t;
  if (diff < 45 * 1000) return "just now";
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(diff / 3600000);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(diff / 86400000);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function paperSittingAverage(p) {
  if (!p.results || p.results.length === 0) return null;
  let total = 0, count = 0;
  for (const r of p.results) {
    const attempts = r.attempts || [];
    if (attempts.length === 0) continue;
    let best = 0;
    for (const a of attempts) {
      const pct = a.maxMarks ? Math.round((a.score / a.maxMarks) * 100) : 0;
      if (pct > best) best = pct;
    }
    total += best; count++;
  }
  return count > 0 ? Math.round(total / count) : null;
}

async function renderRecentActivity() {
  const list = document.getElementById("dashActivityList");
  if (!list) return;

  const [allNodes, allQuotes] = await Promise.all([getAllNodes(), getAllQuotes()]);

  // Index highlights (quotes) and annotations (analysis nodes) per source,
  // plus the latest moment any of them changed, so sources that were analysed
  // surface as a resumable feed entry instead of just "last edited".
  const bySource = new Map();
  const touchSource = (sourceId, ts) => {
    if (!sourceId) return;
    let rec = bySource.get(sourceId);
    if (!rec) { rec = { highlights: 0, notes: new Set(), latestTs: Number(ts || 0) }; bySource.set(sourceId, rec); }
    if (Number(ts || 0) > rec.latestTs) rec.latestTs = Number(ts || 0);
    return rec;
  };
  for (const q of allQuotes || []) {
    if (!q?.link?.sourceId) continue;
    const rec = touchSource(q.link.sourceId, q.updatedAt || q.createdAt);
    rec.highlights++;
    for (const aId of Array.isArray(q.meta?.analysisNodeIds) ? q.meta.analysisNodeIds : []) {
      if (aId) rec.notes.add(aId);
    }
  }
  for (const n of allNodes || []) {
    if (n.type !== "analysis" || !n.id) continue;
    for (const ref of Array.isArray(n.quoteRefs) ? n.quoteRefs : []) {
      if (ref?.sourceId) touchSource(ref.sourceId, n.updatedAt || n.createdAt)?.notes.add(n.id);
    }
  }

  const sources = allNodes.filter(n => isSourceNode(n) && String(n.title || n.name || "").trim());
  const events = [];

  for (const s of sources) {
    const writtenTs = Number(s.updatedAt || s.createdAt || 0);
    const rec = bySource.get(s.id);
    const analysedTs = rec ? rec.latestTs : 0;
    const hasAnalysis = rec && (rec.highlights > 0 || rec.notes.size > 0);
    if (hasAnalysis) {
      events.push({
        kind: "analysed", ts: Math.max(writtenTs, analysedTs),
        s, highlights: rec.highlights, notes: rec.notes.size
      });
    } else if (writtenTs) {
      events.push({ kind: "written", ts: writtenTs, s });
    }
  }

  const completedPapers = allNodes.filter(n =>
    n.type === "pastpaper" && (n.results || []).some(r => (r.attempts || []).length)
  );
  for (const p of completedPapers) {
    events.push({ kind: "paper", ts: Number(p.updatedAt || p.createdAt || 0), p });
  }

  events.sort((a, b) => b.ts - a.ts);

  const rows = [];
  for (const ev of events.slice(0, 6)) {
    if (ev.kind === "paper") {
      const avg = paperSittingAverage(ev.p);
      const label = [ev.p.subject, ev.p.year, ev.p.series].filter(Boolean).join(" \u2014 ");
      const badge = avg !== null
        ? `<span class="dash-activity-badge ${avg >= 60 ? "good" : "low"}">${avg}%</span>`
        : "";
      rows.push(`
        <button type="button" class="dash-activity-row clickable" data-tool="tracker" data-subject="${escapeHtml(ev.p.subject || "")}">
          <span class="dash-activity-icon"><i class="fa-solid fa-file-circle-check"></i></span>
          <div class="dash-activity-info">
            <div class="dash-activity-title">${escapeHtml(label || "Past Paper")}</div>
            <div class="dash-activity-meta">${(ev.p.results || []).length} sitting${(ev.p.results || []).length !== 1 ? "s" : ""} \u00b7 ${escapeHtml(timeAgo(ev.ts))}</div>
          </div>
          ${badge}
        </button>
      `);
    } else {
      const analysed = ev.kind === "analysed";
      const subject = String(ev.s.subject || ev.s.name || "");
      rows.push(`
        <button type="button" class="dash-activity-row clickable" data-tool="analysis"
          data-subject="${escapeHtml(subject)}" data-source="${escapeHtml(ev.s.id)}" data-mode="${analysed ? "reader" : "editor"}">
          <span class="dash-activity-icon"><i class="fa-solid ${analysed ? "fa-marker" : "fa-file-pen"}"></i></span>
          <div class="dash-activity-info">
            <div class="dash-activity-title">${escapeHtml(ev.s.title || ev.s.name || "Untitled Source")}</div>
            <div class="dash-activity-meta">${escapeHtml(subject || "No subject")} \u00b7 ${analysed
              ? `${ev.highlights} highlight${ev.highlights !== 1 ? "s" : ""} \u00b7 ${ev.notes} note${ev.notes !== 1 ? "s" : ""}`
              : "Written"}</div>
          </div>
          <span class="dash-activity-time">${escapeHtml(timeAgo(ev.ts))}</span>
        </button>
      `);
    }
  }

  const analysedTotal = sources.filter(s => {
    const rec = bySource.get(s.id);
    return rec && (rec.highlights > 0 || rec.notes.size > 0);
  }).length;

  const summary = sources.length > 0 || completedPapers.length > 0 ? `
    <div class="dash-activity-stats">
      <div class="dash-activity-stat" title="Past papers you completed">
        <i class="fa-solid fa-file-circle-check"></i>
        <span class="dash-activity-stat-num">${completedPapers.length}</span>
        <span class="dash-activity-stat-label">paper${completedPapers.length !== 1 ? "s" : ""}</span>
      </div>
      <div class="dash-activity-stat" title="Sources you wrote">
        <i class="fa-solid fa-file-pen"></i>
        <span class="dash-activity-stat-num">${sources.length}</span>
        <span class="dash-activity-stat-label">written</span>
      </div>
      <div class="dash-activity-stat" title="Sources you highlighted and annotated">
        <i class="fa-solid fa-marker"></i>
        <span class="dash-activity-stat-num">${analysedTotal}</span>
        <span class="dash-activity-stat-label">analysed</span>
      </div>
    </div>
  ` : "";

  const statsEl = document.getElementById("dashActivityStats");
  if (statsEl) statsEl.innerHTML = summary || "";

  list.innerHTML = rows.join("") || dashEmpty("No activity yet");

  list.querySelectorAll(".dash-activity-row.clickable").forEach(row => {
    const open = () => {
      const { tool, subject, source, mode } = row.dataset;
      loadTool(tool, tool === "tracker"
        ? { subject }
        : { subject, sourceId: source, sourceMode: mode });
    };
    row.addEventListener("click", open);
    row.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
    });
  });
}

function renderNextSessionHandover() {
  const panel = document.getElementById("dashNextSession");
  const text = document.getElementById("dashNextSessionText");
  const focus = readNextSessionFocus();
  if (!panel || !text) return;
  panel.hidden = !focus?.text;
  text.textContent = focus?.text || "";
}

async function openPowerOffDialog() {
  const modal = document.getElementById("powerOffDialog");
  if (!modal) return;

  const status = document.getElementById("powerOffSyncStatus");
  const nextFocus = document.getElementById("powerOffNextFocus");
  const finishButton = document.getElementById("powerOffFinish");
  // Read the shared persisted boundary when opening the dialog. Another tab
  // may have completed Power Off since this tab was loaded.
  sessionStartedAt = readLocalSessionStart();
  const summary = await getActivitySummarySince(sessionStartedAt);

  for (const [id, value] of [
    ["powerOffCardsCreated", summary.cardsCreated],
    ["powerOffCardsRevised", summary.cardsRevised],
    ["powerOffCardsReviewed", summary.cardsReviewed],
    ["powerOffTasksCompleted", summary.tasksCompleted]
  ]) {
    const element = document.getElementById(id);
    if (element) element.textContent = String(value);
  }

  const previousFocus = readNextSessionFocus();
  if (nextFocus) nextFocus.value = previousFocus?.text || "";
  if (status) {
    status.textContent = USE_CLOUD_SYNC
      ? (window.currentUser
          ? "Your local changes are already saved. Finishing will attempt a cloud checkpoint."
          : "Your local changes are saved. Sign in to connect cloud sync.")
      : "Your local changes are already saved. Cloud sync is disabled in this build.";
  }
  if (finishButton) finishButton.disabled = false;
  if (typeof modal.showModal === "function" && !modal.open) modal.showModal();
}

async function finishPowerOffSession() {
  const modal = document.getElementById("powerOffDialog");
  const finishButton = document.getElementById("powerOffFinish");
  const status = document.getElementById("powerOffSyncStatus");
  const nextFocus = document.getElementById("powerOffNextFocus");
  if (finishButton) finishButton.disabled = true;
  if (status) status.textContent = "Saving your handover…";

  const focusText = String(nextFocus?.value || "").trim();
  const onSyncProgress = (event) => {
    const detail = event.detail || {};
    if (!status) return;
    if (detail.status === "waking") {
      status.textContent = `Waking the cloud server… ${Math.floor(Number(detail.elapsedMs || 0) / 1000)}s elapsed. Your local queue is safe.`;
    } else if (detail.phase === "downloading") {
      status.textContent = "Downloading cloud changes before ending the session…";
    } else if (detail.phase === "uploading") {
      status.textContent = `Uploading changes… ${Number(detail.completed || 0)} / ${Number(detail.total || 0)}`;
    } else if (detail.phase === "finalising") {
      status.textContent = "Checking the final cloud updates…";
    }
  };
  window.addEventListener("neuronet-sync-status", onSyncProgress);
  try {
    if (focusText) {
      localStorage.setItem(NEXT_SESSION_FOCUS_KEY, JSON.stringify({
        text: focusText.slice(0, 1000),
        savedAt: Date.now()
      }));
    } else {
      localStorage.removeItem(NEXT_SESSION_FOCUS_KEY);
    }
  } catch {
    // The handover note is optional; the database remains safe if storage is unavailable.
  }

  let checkpointMessage = USE_CLOUD_SYNC
    ? "Your work is saved locally. Sign in to connect cloud sync."
    : "Your work is saved locally. Cloud sync is disabled in this build.";
  if (USE_CLOUD_SYNC && window.currentUser) {
    try {
      const result = await syncNow(window.currentUser);
      if (result.busy) {
        checkpointMessage = "Local checkpoint saved. Another tab is already synchronising; this tab did not start a duplicate cloud run.";
      } else if (result.conflicts > 0) {
        checkpointMessage = `Local checkpoint saved. ${result.conflicts} sync conflict(s) need attention in Data Observatory.`;
      } else if (result.pending > 0) {
        checkpointMessage = `Local checkpoint saved. ${result.pending} change(s) remain safely queued for sync.`;
      } else {
        checkpointMessage = "Cloud checkpoint complete. Your local data is also saved on this device.";
      }
    } catch (error) {
      checkpointMessage = "Your work remains saved locally. The cloud checkpoint could not complete: " + (error?.message || "sync unavailable");
    }
  }

  window.removeEventListener("neuronet-sync-status", onSyncProgress);
  sessionStartedAt = Date.now();
  try { localStorage.setItem(SESSION_STARTED_KEY, String(sessionStartedAt)); } catch {}
  if (modal?.open) modal.close();
  renderNextSessionHandover();

  // Browsers do not let web apps terminate their own tab reliably. Power Off
  // therefore ends the NeuroNet session by placing the workspace behind a
  // simple shutdown screen; Power On restores the same in-memory workspace.
  const app = document.getElementById("app");
  const offScreen = document.getElementById("sessionOffScreen");
  const offMessage = document.getElementById("sessionOffMessage");
  if (offMessage) offMessage.textContent = checkpointMessage;
  if (app) app.inert = true;
  if (offScreen) offScreen.hidden = false;
  document.getElementById("sessionPowerOn")?.focus();
}

async function renderProgressStats() {
  const container = document.getElementById("dashProgressStats");
  if (!container) return;

  try {
    const insights = await getDataInsights({ days: 7 });
    const metrics = [
      ["cardsCreated", "Cards made", "fa-clone"],
      ["cardsRevised", "Cards revised", "fa-pen-to-square"],
      ["cardsReviewed", "Cards reviewed", "fa-brain"],
      ["tasksCompleted", "Tasks completed", "fa-list-check"]
    ];
    container.innerHTML = metrics.map(([key, label, icon]) => `
      <div class="dash-progress-stat" title="${label} today; ${insights.totals[key]} in the last seven days">
        <span class="dash-progress-value">${insights.today[key]}</span>
        <span class="dash-progress-label"><i class="fa-solid ${icon}" aria-hidden="true"></i> ${label}</span>
        <span class="dash-progress-week">${insights.totals[key]} this week</span>
      </div>
    `).join("");

    const note = document.getElementById("dashProgressNote");
    if (note) {
      const hasRecentActivity = Object.keys(insights.totals)
        .some((key) => key !== "day" && insights.totals[key] > 0);
      note.hidden = hasRecentActivity;
      note.textContent = insights.activityTrackingStarted
        ? "No tracked activity in the last seven days yet. Your progress will appear here as you create, revise and review."
        : "Progress tracking begins with activity saved from this version onward; older edit and review history cannot be reconstructed.";
    }
  } catch (error) {
    console.warn("[INSIGHTS] Unable to load progress summary:", error);
    container.innerHTML = "";
  }
}

async function renderDashboard() {
  await Promise.all([
    renderToday(),
    renderQuickActions(),
    renderStudyStreak(),
    renderRecentActivity(),
    renderProgressStats()
  ]);
}

async function initLaunchpad() {
  document.getElementById("dashToday")?.addEventListener("click", handleTodayAction);
  document.getElementById("sessionPowerOn")?.addEventListener("click", () => {
    const offScreen = document.getElementById("sessionOffScreen");
    const app = document.getElementById("app");
    if (offScreen) offScreen.hidden = true;
    if (app) app.inert = false;
    document.getElementById("shellPowerOff")?.focus();
  });
  document.getElementById("shellPowerOff")?.addEventListener("click", (event) => {
    event.stopPropagation();
    openPowerOffDialog();
  });
  document.getElementById("powerOffClose")?.addEventListener("click", () => {
    document.getElementById("powerOffDialog")?.close();
  });
  document.getElementById("powerOffCancel")?.addEventListener("click", () => {
    document.getElementById("powerOffDialog")?.close();
  });
  document.getElementById("powerOffFinish")?.addEventListener("click", finishPowerOffSession);
  document.getElementById("dashClearNextSession")?.addEventListener("click", () => {
    try { localStorage.removeItem(NEXT_SESSION_FOCUS_KEY); } catch {}
    renderNextSessionHandover();
  });
  renderNextSessionHandover();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !currentToolName) renderDashboard();
  });

  await renderDashboard();
  await renderSidebarSubjects();

  const allBtn = document.getElementById("sidebarSubjectAll");
  if (allBtn) {
    allBtn.addEventListener("click", () => selectSidebarSubject(""));
  }
}

async function enterSubjectWorkspace(subject) {
  currentSubject = subject;
  logActivity(subject, "analysis");
  hideLaunchpad();
  await renderSidebarSubjects();
  await loadTool("analysis", { subject });
}

function returnToGlobalLaunchpad() {
  console.log("Returning to global launchpad");
  if (currentToolName === "exam") window.__neuronetExamQuestionCleanup?.();
  previousToolName = "";
  currentToolName = "";
  currentSubject = null;
  setActiveTool("");
  // Notify tools to cleanup their internal state
  if (typeof window.__neuronetOnReturnToGlobal === "function") {
    window.__neuronetOnReturnToGlobal();
  }
  showLaunchpad();
  renderSidebarSubjects();
  renderDashboard();

  // Make the transition back to home prominent on the neural background
  if (window.__neuronetCanvas) {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    // High-strength pulse for prominence
    window.__neuronetCanvas.triggerRadialPulse(cx, cy, 2.2);
    // Burst of energy for "alien intelligent" feel
    setTimeout(() => {
      window.__neuronetCanvas.triggerRandomNodes(15, 0.9);
      window.__neuronetCanvas.triggerVerticalWave(0.5);
    }, 50);
  }
}

// Wire up back button handler
window.__neuronetReturnToLaunchpad = returnToGlobalLaunchpad;

// For tools to register cleanup when returning to global launchpad
window.__neuronetOnReturnToGlobal = null;

// ========== PINNED TOOLS SIDEBAR ==========

async function initPinnedToolsSidebar() {
  const container = document.getElementById("toolButtonsContainer");
  if (!container) return;

  // An empty pin set is a valid first-use state. Onboarding offers a small
  // optional starter selection; existing saved pins are never rewritten here.
  await renderPinnedToolsSidebar();
}

async function renderPinnedToolsSidebar() {
  const container = document.getElementById("toolButtonsContainer");
  if (!container) return;

  const pinnedTools = await getPinnedTools();
  const toolCount = document.getElementById("sidebarToolCount");
  if (toolCount) toolCount.textContent = String(pinnedTools.length);

  container.innerHTML = pinnedTools.map((pinned, index) => {
    const def = toolDefinitions[pinned.toolId];
    if (!def) return "";
    const isActive = currentToolName === pinned.toolId ? "active" : "";
    return `
      <div class="tool-btn-wrapper entering ${isActive}" data-tool="${pinned.toolId}">
        <button class="tool-btn" data-tool="${pinned.toolId}" aria-label="Open ${escapeHtml(def.name)}" title="${escapeHtml(def.name)}" ${isActive ? 'aria-current="page"' : ''}>
          <span class="tool-icon" aria-hidden="true"><i class="${escapeHtml(def.icon)}"></i></span>
          <span class="tool-label">${escapeHtml(def.name)}</span>
        </button>
        <div class="tool-actions-menu">
          <button class="tool-action-btn pin" data-action="unpin" data-tool="${pinned.toolId}" title="Unpin">Unpin</button>
        </div>
      </div>
    `;
  }).join("");

  container.querySelectorAll(".tool-btn-wrapper").forEach((wrapper, i) => {
    setTimeout(() => {
      wrapper.classList.remove("entering");
      wrapper.classList.add("entered");
    }, 50 + i * 40);
  });

  container.querySelectorAll(".tool-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const toolName = btn.dataset.tool;
      const subject = currentSubject;
      window.closeSubjectDrawer?.();
      hideLaunchpad();
      loadTool(toolName, { subject });
    });
  });

  container.querySelectorAll(".tool-btn-wrapper").forEach(wrapper => {
    wrapper.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      container.querySelectorAll(".tool-btn-wrapper.show-actions").forEach(el => {
        if (el !== wrapper) el.classList.remove("show-actions");
      });
      wrapper.classList.toggle("show-actions");
    });
  });

  document.addEventListener("click", () => {
    container.querySelectorAll(".tool-btn-wrapper.show-actions").forEach(el => {
      el.classList.remove("show-actions");
    });
  });

  container.querySelectorAll(".tool-action-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const action = btn.dataset.action;
      const toolId = btn.dataset.tool;
      if (action === "unpin") {
        showUnpinModal(toolId);
      }
      btn.closest(".tool-btn-wrapper").classList.remove("show-actions");
    });
  });
}

// ========== SIDEBAR SUBJECT SWITCHER ==========

let subjectPillMenu = null;

function ensureSubjectPillMenu() {
  if (subjectPillMenu) return subjectPillMenu;
  subjectPillMenu = document.createElement("div");
  subjectPillMenu.className = "subject-pill-menu";
  subjectPillMenu.innerHTML = `
    <button data-action="rename">Rename</button>
    <button data-action="delete" class="danger">Delete</button>
  `;
  document.body.appendChild(subjectPillMenu);
  document.addEventListener("click", () => subjectPillMenu.classList.remove("open"));
  return subjectPillMenu;
}

let subjectEditMode = false;
function orderSubjects(records) { return [...records].sort(compareSubjectRecords); }
async function readSubjects() { try { return await getSubjects(); } catch (error) { console.warn("Could not load subjects:", error); return []; } }
async function createSubjectFromShell() {
  const typed = await dialog.prompt("New subject name (e.g. Biology):", ""); if (typed === null) return;
  const parsed = parseSubjectName(typed); if (!parsed.name) return;
  const levelInput = await dialog.prompt("Subject level (leave blank for General):", parsed.level); if (levelInput === null) return;
  const level = String(levelInput).trim(); const key = subjectKey(parsed.name, level);
  const existing = (await readSubjects()).find((s) => s.key.toLowerCase() === key.toLowerCase());
  if (existing) { toast(`Subject “${key}” already exists.`); await selectSidebarSubject(existing.id); return; }
  const record = await addSubject({ name: parsed.name, level }); await renderSidebarSubjects(); await renderDashboard();
  toast(`Subject “${record.name}” created.`); await selectSidebarSubject(record.id);
}
async function renameSubjectFromShell(id) {
  const record = await (async () => (await readSubjects()).find((s) => s.id === id || s.key === id))(); if (!record) return;
  const nameInput = await dialog.prompt("Subject name:", record.name); if (nameInput === null) return;
  const levelInput = await dialog.prompt("Subject level (leave blank for General):", record.level); if (levelInput === null) return;
  const name = String(nameInput).trim(); const level = String(levelInput).trim(); const key = subjectKey(name, level); if (!name || key === record.key) return;
  const collision = (await readSubjects()).find((s) => s.id !== record.id && s.key.toLowerCase() === key.toLowerCase());
  try {
    if (collision) { if (!await dialog.confirm(`Merge “${record.name} — ${record.level || "General"}” into “${collision.name} — ${collision.level || "General"}”?`, "Continue", "danger")) return; if (!await dialog.confirm("This permanently merges both subjects and their content. Continue?", "Merge subjects", "danger")) return; await mergeSubjects(record.id, collision.id); }
    else { if (!await dialog.confirm(`Rename “${record.name}” to “${name}” and set level to “${level || "General"}”?`, "Rename")) return; await renameSubject(record.id, { name, level }); }
  } catch (error) { await dialog.alert(error.message); return; }
  if (currentSubjectId === record.id) { currentSubject = collision ? collision.key : key; if (collision) currentSubjectId = collision.id; }
  await renderSidebarSubjects(); await renderDashboard();
  if (currentToolName && currentSubjectId) {
    const selected = (await readSubjects()).find((s) => s.id === currentSubjectId);
    if (selected) await loadTool(currentToolName, { subject: selected.key, subjectId: selected.id, subjectLabel: selected.name, subjectLevel: selected.level });
  }
}
async function deleteSubjectFromShell(id) {
  const record = (await readSubjects()).find((s) => s.id === id || s.key === id); if (!record) return;
  const name = record.name;
  if ((await dialog.prompt(`Type the subject name to confirm deletion:\n${name}`, "") || "").trim() !== name) return;
  if (!await dialog.confirm(`Permanently delete “${name}” and all its content?`, "Delete subject", "danger")) return;
  await deleteSubject(record.id); if (currentSubjectId === record.id) await selectSidebarSubject(null); else { await renderSidebarSubjects(); await renderDashboard(); }
}
function setSubjectEditMode(enabled) {
  subjectEditMode = !!enabled;
  const btn = document.getElementById("sidebarSubjectEdit");
  if (btn) {
    btn.classList.toggle("active", subjectEditMode);
    btn.setAttribute("aria-pressed", String(subjectEditMode));
    btn.title = subjectEditMode ? "Done editing subjects" : "Edit subjects";
    btn.setAttribute("aria-label", btn.title);
    btn.innerHTML = subjectEditMode
      ? '<i class="fa-solid fa-check" aria-hidden="true"></i>'
      : '<i class="fa-solid fa-pen" aria-hidden="true"></i>';
  }
  renderSidebarSubjects();
}

function subjectPillMarkup(record) {
  return `<button type="button" class="subject-pill ${record.id === currentSubjectId ? "active" : ""}" data-subject-id="${escapeHtml(record.id)}" data-subject="${escapeHtml(record.key)}">${escapeHtml(record.name)}</button>`;
}
function subjectEditRowMarkup(record, group) {
  const safe = escapeHtml(record.name);
  return `<div class="subject-edit-row" data-subject-id="${escapeHtml(record.id)}" data-subject="${escapeHtml(record.key)}" data-group="${escapeHtml(group)}" title="Drag to reorder"><span class="subject-drag-handle" aria-hidden="true"><i class="fa-solid fa-grip-vertical"></i></span><span class="subject-edit-name">${safe}</span><span class="subject-edit-actions"><button type="button" class="subject-row-btn" data-action="rename" title="Rename ${safe}" aria-label="Rename ${safe}"><i class="fa-solid fa-pen" aria-hidden="true"></i></button><button type="button" class="subject-row-btn danger" data-action="delete" title="Delete ${safe}" aria-label="Delete ${safe}"><i class="fa-solid fa-trash" aria-hidden="true"></i></button></span></div>`;
}

const SUBJECT_DRAG_THRESHOLD = 4;
const SUBJECT_TOUCH_SLOP = 8;
const SUBJECT_LONG_PRESS_MS = 280;

function subjectRowIds() {
  return [...document.querySelectorAll(".subject-edit-row")].map((item) => item.dataset.subjectId);
}

function findSubjectScrollParent(el) {
  let node = el.parentElement;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) return node;
    node = node.parentElement;
  }
  return null;
}

// FLIP the siblings around the gap so the list slides instead of jumping.
function animateSubjectReflow(container, mutate) {
  if (typeof Element.prototype.animate !== "function") { mutate(); return; }
  const items = [...container.querySelectorAll(".subject-edit-row:not(.dragging)")];
  const firstTops = new Map(items.map((item) => [item, item.getBoundingClientRect().top]));
  mutate();
  items.forEach((item) => {
    const delta = firstTops.get(item) - item.getBoundingClientRect().top;
    if (Math.abs(delta) < 0.5) return;
    item.getAnimations?.().forEach((animation) => animation.cancel());
    item.animate(
      [{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }],
      { duration: 150, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" }
    );
  });
}

// Whole-row pointer drag with a lifted row and a live drop gap. Reordering is
// confined to the row's group so qualifier sections stay contiguous. Touch
// needs a short hold first, otherwise dragging would swallow sidebar scroll.
function attachSubjectDrag(row) {
  let press = null;
  let drag = null;

  const clearPress = () => {
    if (press?.timer) clearTimeout(press.timer);
    press = null;
  };

  const positionRow = (clientY) => {
    if (!drag) return;
    // Reordering is vertical, so keep the lifted row aligned with the list
    // instead of letting it drift sideways with the pointer.
    drag.rowEl.style.transform = `translate3d(0, ${clientY - drag.startY}px, 0)`;
  };

  const movePlaceholder = (clientY, animate) => {
    if (!drag) return;
    const { rows, placeholder } = drag;
    const siblings = [...rows.querySelectorAll(".subject-edit-row:not(.dragging)")];
    let before = null;
    for (const sibling of siblings) {
      const rect = sibling.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) {
        before = sibling;
        break;
      }
    }
    if (before ? placeholder.nextElementSibling === before : placeholder === rows.lastElementChild) return;
    const apply = () => rows.insertBefore(placeholder, before);
    if (animate) animateSubjectReflow(rows, apply);
    else apply();
  };

  const autoScroll = () => {
    if (!drag) return;
    drag.frame = null;
    const scroller = drag.scrollParent;
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const edge = Math.min(48, rect.height / 3);
    let delta = 0;
    if (drag.pointerY < rect.top + edge) delta = -Math.ceil((rect.top + edge - drag.pointerY) / 3);
    else if (drag.pointerY > rect.bottom - edge) delta = Math.ceil((drag.pointerY - (rect.bottom - edge)) / 3);
    delta = Math.max(-16, Math.min(16, delta));
    if (!delta) return;
    scroller.scrollTop += delta;
    positionRow(drag.pointerY);
    movePlaceholder(drag.pointerY, false);
    drag.frame = requestAnimationFrame(autoScroll);
  };

  const beginDrag = (pointerType, clientX, clientY) => {
    if (!press || drag) return;
    const rows = row.parentElement;
    if (!rows) return;
    const rect = row.getBoundingClientRect();
    const initialOrder = subjectRowIds();
    const initialNext = row.nextElementSibling;
    const placeholder = document.createElement("div");
    placeholder.className = "subject-drop-placeholder";
    placeholder.style.height = `${rect.height}px`;
    rows.insertBefore(placeholder, row);
    document.body.appendChild(row);
    drag = {
      pointerId: press.pointerId,
      rowEl: row,
      rows,
      placeholder,
      initialNext,
      initialOrder,
      scrollParent: findSubjectScrollParent(placeholder),
      startY: clientY,
      pointerY: clientY,
      frame: null,
      touchMove: null
    };
    clearPress();

    row.classList.add("dragging");
    row.style.left = `${rect.left}px`;
    row.style.top = `${rect.top}px`;
    row.style.width = `${rect.width}px`;
    row.style.height = `${rect.height}px`;
    row.style.margin = "0";
    document.body.classList.add("subject-reordering");

    if (pointerType === "touch") {
      // The browser still owns the gesture after a long press; swallowing
      // touchmove at the document captures it before scrolling begins.
      drag.touchMove = (event) => { if (event.cancelable) event.preventDefault(); };
      document.addEventListener("touchmove", drag.touchMove, { passive: false, capture: true });
      navigator.vibrate?.(8);
    }
  };

  const finishDrag = (commit) => {
    if (!drag) return;
    const current = drag;
    drag = null;
    if (current.frame) cancelAnimationFrame(current.frame);
    if (current.touchMove) document.removeEventListener("touchmove", current.touchMove, { capture: true });
    // Measure the lifted row before dropping its fixed styles, otherwise the
    // inline left/top offsets would throw off the drop animation origin.
    const from = current.rowEl.getBoundingClientRect();
    document.body.classList.remove("subject-reordering");
    current.rowEl.classList.remove("dragging");
    if (commit) current.rows.insertBefore(current.rowEl, current.placeholder);
    else current.rows.insertBefore(current.rowEl, current.initialNext);
    current.placeholder.remove();
    current.rowEl.removeAttribute("style");

    const to = current.rowEl.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    const canAnimate = typeof current.rowEl.animate === "function";
    if (commit && canAnimate && (dx || dy)) {
      current.rowEl.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
        { duration: 160, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" }
      );
    }
    if (!commit) return;

    const finalOrder = subjectRowIds();
    if (finalOrder.join("\u0000") === current.initialOrder.join("\u0000")) return;

    Promise.resolve(setSubjectOrder(finalOrder))
      .catch(() => {})
      .then(async () => {
        if (canAnimate) {
          const animations = current.rowEl.getAnimations?.() || [];
          if (animations.length) await Promise.allSettled(animations.map((animation) => animation.finished));
        }
        if (!drag) renderSidebarSubjects();
      });
  };

  // Listen on <body> with pointer capture instead of on the row itself: the
  // lifted row is reparented, and moving it out of the sidebar would drop a
  // capture held by the row mid-gesture.
  let gesturePointerId = null;

  const stopTracking = () => {
    document.body.removeEventListener("pointermove", onPointerMove);
    document.body.removeEventListener("pointerup", onPointerUp);
    document.body.removeEventListener("pointercancel", onPointerCancel);
    window.removeEventListener("blur", onWindowBlur);
    if (gesturePointerId != null) {
      try {
        if (document.body.hasPointerCapture?.(gesturePointerId)) {
          document.body.releasePointerCapture(gesturePointerId);
        }
      } catch { /* pointer already released */ }
      gesturePointerId = null;
    }
  };

  const onPointerMove = (event) => {
    if (event.pointerId !== gesturePointerId) return;
    if (press) {
      press.lastX = event.clientX;
      press.lastY = event.clientY;
      const distance = Math.hypot(event.clientX - press.startX, event.clientY - press.startY);
      if (press.pointerType === "touch") {
        if (distance > SUBJECT_TOUCH_SLOP) clearPress();
      } else if (distance >= SUBJECT_DRAG_THRESHOLD) {
        beginDrag(press.pointerType, event.clientX, event.clientY);
      }
    }
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (event.cancelable) event.preventDefault();
    drag.pointerY = event.clientY;
    positionRow(event.clientY);
    movePlaceholder(event.clientY, true);
    if (drag.scrollParent && !drag.frame) drag.frame = requestAnimationFrame(autoScroll);
  };

  const onPointerUp = (event) => {
    if (event.pointerId !== gesturePointerId) return;
    clearPress();
    if (drag) finishDrag(true);
    stopTracking();
  };

  const onPointerCancel = (event) => {
    if (event.pointerId !== gesturePointerId) return;
    clearPress();
    if (drag) finishDrag(false);
    stopTracking();
  };

  const onWindowBlur = () => {
    clearPress();
    if (drag) finishDrag(false);
    stopTracking();
  };

  row.addEventListener("pointerdown", (event) => {
    if (!subjectEditMode || drag || press || gesturePointerId != null) return;
    if (!event.isPrimary) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target.closest?.("button, a, input, textarea, select")) return;
    press = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      timer: null
    };
    gesturePointerId = event.pointerId;
    document.body.addEventListener("pointermove", onPointerMove);
    document.body.addEventListener("pointerup", onPointerUp);
    document.body.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("blur", onWindowBlur);
    try { document.body.setPointerCapture(event.pointerId); } catch { /* unsupported */ }
    if (event.pointerType === "touch") {
      press.timer = setTimeout(() => {
        if (!press) return;
        beginDrag("touch", press.lastX, press.lastY);
      }, SUBJECT_LONG_PRESS_MS);
    }
  });
}

async function renderSidebarSubjects() {
  const listEl = document.getElementById("sidebarSubjectList"); const quickListEl = document.getElementById("sidebarQuickSubjectList"); const allBtn = document.getElementById("sidebarSubjectAll"); if (!allBtn) return;
  const subjects = orderSubjects(await readSubjects()); const subjectCount = document.getElementById("sidebarSubjectCount"); if (subjectCount) subjectCount.textContent = String(subjects.length);
  const scrollBox = document.getElementById("sidebarSubjects"); const scrollTop = scrollBox?.scrollTop || 0;
  allBtn.classList.toggle("active", !currentSubjectId); allBtn.setAttribute("aria-current", !currentSubjectId ? "page" : "false");
  const groups = groupSubjectRecords(subjects); const showLabels = true;
  if (listEl) { listEl.innerHTML = subjects.length ? groups.map((g) => `<div class="subject-group" data-group="${escapeHtml(g.label)}">${showLabels ? `<div class="subject-group-label">${escapeHtml(g.label)}</div>` : ""}<div class="subject-group-rows">${g.subjects.map((record) => subjectEditMode ? subjectEditRowMarkup(record, g.label) : subjectPillMarkup(record)).join("")}</div></div>`).join("") : `<div class="subject-empty">No subjects yet</div>`; if (scrollBox) scrollBox.scrollTop = scrollTop; }
  if (quickListEl) quickListEl.innerHTML = `<button type="button" role="menuitem" class="quick-subject-item ${!currentSubjectId ? "active" : ""}" data-subject=""><span class="quick-subject-dot"></span><span>All subjects</span></button>${groups.map((g) => `${showLabels ? `<div class="quick-group-label">${escapeHtml(g.label)}</div>` : ""}${g.subjects.map((r) => `<button type="button" role="menuitem" class="quick-subject-item ${r.id === currentSubjectId ? "active" : ""}" data-subject-id="${escapeHtml(r.id)}" data-subject="${escapeHtml(r.key)}"><span class="quick-subject-dot"></span><span>${escapeHtml(r.name)}</span></button>`).join("")}`).join("")}`;
  listEl?.querySelectorAll(".subject-pill").forEach((btn) => { btn.addEventListener("click", () => selectSidebarSubject(btn.dataset.subjectId)); btn.addEventListener("contextmenu", (event) => { event.preventDefault(); const menu = ensureSubjectPillMenu(); menu.style.left = `${event.clientX}px`; menu.style.top = `${event.clientY}px`; menu.classList.add("open"); menu.querySelectorAll("button").forEach((action) => { action.onclick = () => action.dataset.action === "rename" ? renameSubjectFromShell(btn.dataset.subjectId) : deleteSubjectFromShell(btn.dataset.subjectId); }); }); });
  listEl?.querySelectorAll(".subject-edit-row").forEach((row) => { row.querySelector('[data-action="rename"]')?.addEventListener("click", () => renameSubjectFromShell(row.dataset.subjectId)); row.querySelector('[data-action="delete"]')?.addEventListener("click", () => deleteSubjectFromShell(row.dataset.subjectId)); attachSubjectDrag(row); });
  quickListEl?.querySelectorAll(".quick-subject-item").forEach((btn) => btn.addEventListener("click", () => { selectSidebarSubject(btn.dataset.subjectId || null); document.getElementById("sidebarQuickSubjectsMenu")?.classList.remove("open"); document.getElementById("sidebarQuickSubjects")?.setAttribute("aria-expanded", "false"); }));
}

async function selectSidebarSubject(subject) {
  if (typeof window.closeSubjectDrawer === "function") window.closeSubjectDrawer();
  const record = subject ? (typeof subject === "object" ? subject : await (async () => { const rows = await readSubjects(); return rows.find((r) => r.id === subject || r.key === subject) || null; })()) : null;
  const next = record?.key || null; const nextId = record?.id || null; const subjectChanged = nextId !== currentSubjectId;
  currentSubject = next; currentSubjectId = nextId; setActiveTool(currentToolName); await renderSidebarSubjects(); if (!subjectChanged) return;
  if (currentToolName === "mindmap" && typeof window.__neuronetMindmapSetSubject === "function") window.__neuronetMindmapSetSubject(next);
  else if (currentToolName) loadTool(currentToolName, record ? { subject: record.key, subjectId: record.id, subjectLabel: record.name, subjectLevel: record.level } : {});
  else if (next) enterSubjectWorkspace(next); else returnToGlobalLaunchpad();
}

window.__neuronetSelectSubject = selectSidebarSubject;

window.__neuronetRefreshSubjects = async () => {
  await renderSidebarSubjects();
};

// ========== UNPIN MODAL ==========

let pendingUnpinTool = null;

function showUnpinModal(toolId) {
  pendingUnpinTool = toolId;
  const def = toolDefinitions[toolId];
  document.getElementById("unpinToolName").textContent = def?.name || toolId;
  document.getElementById("unpinModal").style.display = "flex";
}

function hideUnpinModal() {
  pendingUnpinTool = null;
  document.getElementById("unpinModal").style.display = "none";
}

async function confirmUnpin() {
  if (!pendingUnpinTool) return;
  await unpinTool(pendingUnpinTool);
  hideUnpinModal();
  await renderPinnedToolsSidebar();
}

// A localhost build is allowed to run on any port. The badge is the ownership
// marker: it links the local copy back to the portfolio instead of pretending
// to be the official deployment. This is deliberately not a security boundary;
// the app is local-first and anyone running a copy can edit it.
function installDevWatermark() {
  if (document.getElementById("devWatermark")) return;
  const watermark = document.createElement("a");
  watermark.id = "devWatermark";
  watermark.href = "https://aigsniperyt.github.io/";
  watermark.target = "_blank";
  watermark.rel = "noopener";
  watermark.textContent = "DEV BUILD · aigsniperyt.github.io";
  watermark.title = "Local development build. Portfolio: https://aigsniperyt.github.io/";
  watermark.setAttribute("aria-label", "Local development build. Open the portfolio.");
  Object.assign(watermark.style, {
    position: "fixed",
    right: "10px",
    bottom: "10px",
    zIndex: "2147483647",
    padding: "4px 9px",
    borderRadius: "999px",
    border: "1px solid rgba(var(--accent-rgb),0.35)",
    background: "rgba(var(--surface-deep-rgb),0.82)",
    color: "var(--accent)",
    fontFamily: "var(--font-ui), system-ui, sans-serif",
    fontSize: "10px",
    fontWeight: "600",
    lineHeight: "1.4",
    letterSpacing: "0.04em",
    textDecoration: "none",
    opacity: "0.72",
    backdropFilter: "blur(6px)",
    pointerEvents: "auto",
  });
  watermark.addEventListener("mouseenter", () => {
    watermark.style.opacity = "1";
  });
  watermark.addEventListener("mouseleave", () => {
    watermark.style.opacity = "0.72";
  });
  document.body.appendChild(watermark);
}

// ========== TOOL CATALOGUE ==========

// ========== EVENT LISTENERS ==========
document.addEventListener("DOMContentLoaded", async () => {
  installDiag();
  toolContainer = document.getElementById("toolContainer");
  setProfileUI(null);

  systemMessages = createSystemMessages({
    root: document.getElementById("nnSystemMessageRoot"),
    getScope: () => getCurrentDBName()
  });
  window.neuronetSystemMessages = systemMessages;

  // Offer one concrete, evidence-based first step when Scheduler has no
  // active Topic to work from. This is workspace-scoped and non-blocking.
  document.addEventListener("neuronet-tool-changed", async (event) => {
    if (event.detail?.tool !== "scheduler" || !systemMessages) return;
    try {
      const [subjects, topics] = await Promise.all([getAllSubjects(), getAllTopics()]);
      if (!subjects.length) return;

      const requestedSubjectId = currentSubjectId || null;
      const subject = requestedSubjectId
        ? subjects.find((record) => record.id === requestedSubjectId) || null
        : subjects.length === 1 ? subjects[0] : null;
      const activeTopics = topics.filter((topic) =>
        topic.status !== "archived" &&
        (!subject || topic.subjectId === subject.id) &&
        (subject || !requestedSubjectId)
      );
      if (activeTopics.length) return;
      if (!subject && topics.some((topic) => topic.status !== "archived")) return;

      const subjectLabel = subject?.name || "";
      systemMessages.publish({
        id: "scheduler-topic-starter-v1:" + (subject?.id || "workspace"),
        source: "scheduler",
        sourceLabel: "Scheduler",
        kind: "guidance",
        priority: 2,
        title: "Start with a topic",
        body: subject
          ? "There are no active Topics for " + subjectLabel + " yet. Add one here, then record revision even when you studied away from NeuroNet—no flashcards or exam questions needed."
          : "Scheduler can suggest revision work before you add flashcards or exam questions. Choose a subject and add a Topic, then record revision even when you studied elsewhere.",
        reason: subject
          ? "This subject has no active Topics yet, so there is no topic revision history to use for its rolling recommendations."
          : "Your workspace has subjects but no active Topics. Topic revision can be recorded independently of Memory cards and Exam Questions.",
        cooldownMs: 24 * 60 * 60 * 1000,
        action: {
          label: subject ? "Add your first topic" : "Choose a subject",
          onClick: () => {
            const panel = document.getElementById("schedulerTopicsPanel");
            const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
            panel?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
            const subjectSelect = document.getElementById("schedulerSubject");
            const titleInput = document.getElementById("schedulerTopicTitle");
            if (subject && subjectSelect && subjectSelect.value !== subject.id) {
              subjectSelect.value = subject.id;
              subjectSelect.dispatchEvent(new Event("change", { bubbles: true }));
            }
            (subject ? titleInput : subjectSelect)?.focus({ preventScroll: true });
          }
        }
      });
    } catch (error) {
      console.warn("[SYSTEM MESSAGES] Scheduler topic guidance was not evaluated:", error);
    }
  });

  sidebarModeController = initSidebarMode({ storage: window.localStorage });
  window.__neuronetSidebarMode = sidebarModeController;

  initTimerDock({
    store: timerStore,
    toast,
    openTool: (name) => loadTool(name, {}),
    isToolActive: () => currentToolName === "timer"
  });

  const loadingOverlay = document.getElementById("loadingOverlay");
  const loadingMessage = document.getElementById("loadingMessage");
  const loadingCheckmark = document.getElementById("loadingCheckmark");
  const appElement = document.getElementById("app");
  const pendingRestoreAtStartup = Boolean(getPendingCloudRestoreAccount());
  if (pendingRestoreAtStartup) {
    window.neuronetAccountReady = false;
    loadingMessage.textContent = "Resuming the cloud restore before enabling this workspace...";
    loadingCheckmark.classList.remove("show");
  }

  // Origin validation. Only the official GitHub Pages host and localhost are
  // allowed. Localhost is allowed on any port so Live Server and other local
  // static servers work. Non-native local copies show a small ownership badge;
  // the Qt host injects its marker at DocumentCreation and suppresses that badge.
  const OFFICIAL_HOST = "aigsniperyt.github.io";
  const hostname = window.location.hostname;
  const isOfficialHost = hostname === OFFICIAL_HOST;
  const isLocalhost =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1";
  const isAllowed = isOfficialHost || isLocalhost;

  if (isLocalhost && !window.__NEURONET_NATIVE_HOST__) installDevWatermark();

  if (!isAllowed) {
    loadingOverlay.style.display = "flex";
    loadingMessage.innerHTML = `<span style="color:#ff6b6b;font-size:1.2rem;">&#10060; Access denied</span>`;
    const checkmark = loadingOverlay.querySelector(".checkmark");
    if (checkmark) checkmark.remove();
    return;
  }

  loadingOverlay.style.display = "flex";
  loadingMessage.textContent = "Connecting to the server...";

  const sidebarEl = document.getElementById("sidebar");
  const launchpadEl = document.getElementById("globalLaunchpad");
  if (sidebarEl) sidebarEl.classList.add("entering");
  if (launchpadEl) launchpadEl.classList.add("entering");

  await initDB();
  DB_READY = true;

  // Every card needs a canonical deck home. This is idempotent and backfills
  // pre-deck databases into an Unsorted deck per subject.
  try {
    await ensureSubjectIdentity();
    await ensureDeckMembership();
  } catch (error) {
    console.error("[DECKS] membership backfill failed:", error);
  }

  // Cards are the study source of truth. Legacy quote/cue pairs are optional
  // context only; they are never auto-converted into cards.

  // The tag store is a derived index. Reconcile it with the records so an old
  // database cannot keep orphaned tags or tags that no longer exist.
  const [tagNodes, tagQuotes, tagCards] = await Promise.all([
    getAllNodes(),
    getAllQuotes(),
    getAllCards()
  ]);
  await syncTagStoreFromData({
    nodes: tagNodes,
    quotes: tagQuotes,
    cards: tagCards
  });

  // Local workspace loading is normally the startup critical path. A pending
  // cloud-authoritative restore is the exception: keep the loading overlay in
  // place so the user cannot edit a partially restored workspace before the
  // saved recovery operation has resumed.
  if (pendingRestoreAtStartup) {
    loadingMessage.textContent = "Local workspace ready. Finishing the pending cloud restore...";
    loadingCheckmark.classList.remove("show");
  } else {
    loadingMessage.textContent = "Local workspace ready!";
    loadingCheckmark.classList.add("show");
    await new Promise(r => setTimeout(r, 250));
    loadingOverlay.classList.add("fade-out");
    await new Promise(r => setTimeout(r, 250));
    loadingOverlay.classList.add("completed");
    loadingOverlay.style.display = "none";
  }

  if (canvasEl) {
    canvasEl.style.filter = "brightness(0.85) contrast(1.15)";
  }

  const sidebarElDone = document.getElementById("sidebar");
  sidebarElDone?.classList.remove("entering");
  sidebarElDone?.classList.add("entered");
  if (launchpadEl) {
    launchpadEl.classList.remove("entering");
    launchpadEl.classList.add("entered");
  }

  const sidebarTools = document.querySelectorAll(".tool-btn-wrapper.entering");
  sidebarTools.forEach((tool, i) => {
    setTimeout(() => {
      tool.classList.remove("entering");
      tool.classList.add("entered");
    }, 50 + i * 40);
  });

  window.addEventListener("neuronet-open-tool", (e) => {
    const detail = e.detail || {};
    if (detail.tool) loadTool(detail.tool, detail);
  });

  const profileElem = document.getElementById("sidebarProfile");
  const dropdown = document.getElementById("dropdown");
  const authActionBtn = document.getElementById("authActionBtn");
  const logoutBtn = document.getElementById("logoutBtn");
  const exportJsonBtn = document.getElementById("exportJsonBtn");
  const importJsonBtn = document.getElementById("importJsonBtn");
  const importJsonInput = document.getElementById("importJsonInput");
  const importDemoBtn = document.getElementById("importDemoBtn");
  const deleteDataBtn = document.getElementById("deleteDataBtn");
  const themeBtn = document.getElementById("themeBtn");
  const themeModal = document.getElementById("themeModal");
  const themeGrid = document.getElementById("themeGrid");
  const themeModalClose = document.getElementById("themeModalClose");
  const themeDone = document.getElementById("themeDone");
  const modeToggle = document.getElementById("modeToggle");
  const sidebarModeToggle = document.getElementById("sidebarModeToggle");
  const neuralToggle = document.getElementById("neuralToggle");

  // The head script already applied the saved appearance before paint.
  // Re-apply here so the modal state, browser chrome and canvas agree.
  applyTheme(getSavedThemeId(), { persist: false });
  applyMode(getSavedMode(), { persist: false });
  applyNeural(getSavedNeural(), { persist: false });

  const setProfileDropdown = (open) => {
    if (!dropdown) return;
    dropdown.style.display = open ? "block" : "none";
    dropdown.classList.toggle("profile-menu-open", open);
  };

  onboardingController=createOnboarding({
    toolDefinitions,themes:THEMES,getDatabaseName:getCurrentDBName,
    getPinnedTools,pinTool,unpinTool,replacePinnedTools,setPinnedToolsOrder,renderPinnedToolsSidebar,
    applyTheme,applyMode,getThemeId:getSavedThemeId,getMode:getSavedMode,
    openTool:async(id)=>loadTool(id,{subject:currentSubject||""}),
    enterDemoWorkspace:enterOnboardingDemoWorkspace
  });
  onboardingController.mount();
  document.getElementById("workspaceSetupBtn")?.addEventListener("click",async(event)=>{
    event.stopPropagation();setProfileDropdown(false);await onboardingController.open();
  });
  document.querySelector(".workspace-advanced-actions summary")?.addEventListener("click",(event)=>event.stopPropagation());
  document.getElementById("workspaceTourBtn")?.addEventListener("click",(event)=>{
    event.stopPropagation();setProfileDropdown(false);onboardingController.openTour({returnFocus:document.getElementById("sidebarProfile")});
  });
  document.getElementById("workspacePreviewBtn")?.addEventListener("click",async(event)=>{
    event.stopPropagation();setProfileDropdown(false);
    if(isScratchPreviewMode()){returnFromScratchPreview();return;}
    try{await enterScratchPreviewWorkspace();}catch(error){toast(error.message||"Could not open a new-learner workspace.");}
  });
  // Delegate the preview controls from document so they remain reliable if
  // the banner is replaced during workspace/UI refreshes.
  document.addEventListener("click", async (event) => {
    const target = event.target?.closest?.("#resetScratchWorkspaceBtn, #scratchReturnBtn");
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    if (target.id === "resetScratchWorkspaceBtn") {
      await resetScratchPreviewWorkspace();
    } else {
      returnFromScratchPreview();
    }
  }, true);
  document.body.dataset.scratchControlsReady = "true";
  document.getElementById("sampleWorkspaceBtn")?.addEventListener("click",async(event)=>{
    event.stopPropagation();setProfileDropdown(false);
    try{await enterOnboardingDemoWorkspace();}catch(error){toast(error.message||"Could not open the sample workspace.");}
  });
  document.getElementById("deleteSampleWorkspaceBtn")?.addEventListener("click",async(event)=>{
    event.stopPropagation();setProfileDropdown(false);
    if(!window.confirm("Delete the separate sample workspace and all changes made inside it? Your real workspace is not affected."))return;
    try{await discardOnboardingDemoWorkspace();}catch(error){toast(error.message||"Could not delete the sample workspace.");}
  });
  document.getElementById("browseToolsBtn")?.addEventListener("click",()=>{
    window.closeSubjectDrawer?.();onboardingController.openCatalogue();
  });

  if (profileElem) {
    profileElem.addEventListener("click", (e) => {
      e.stopPropagation();
      setProfileDropdown(dropdown.style.display !== "block");
    });
  }

  document.addEventListener("click", () => {
    setProfileDropdown(false);
    document.getElementById("sidebarQuickSubjectsMenu")?.classList.remove("open");
    document.getElementById("sidebarQuickSubjects")?.setAttribute("aria-expanded", "false");
  });

  // Mobile navigation drawer: hamburger opens, backdrop / selection closes.
  const hamburger = document.getElementById("sidebarHamburger");
  const quickSubjectsBtn = document.getElementById("sidebarQuickSubjects");
  const quickSubjectsMenu = document.getElementById("sidebarQuickSubjectsMenu");
  const subjectAddBtn = document.getElementById("sidebarSubjectAdd");
  const subjectEditBtn = document.getElementById("sidebarSubjectEdit");
  const quickSubjectAddBtn = document.getElementById("sidebarQuickSubjectAdd");
  const quickSubjectEditBtn = document.getElementById("sidebarQuickSubjectEdit");

  if (subjectAddBtn) {
    subjectAddBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      createSubjectFromShell();
    });
  }
  if (subjectEditBtn) {
    subjectEditBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setSubjectEditMode(!subjectEditMode);
    });
  }
  if (quickSubjectAddBtn) {
    quickSubjectAddBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      createSubjectFromShell();
    });
  }
  if (quickSubjectEditBtn) {
    quickSubjectEditBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      quickSubjectsMenu?.classList.remove("open");
      quickSubjectsBtn?.setAttribute("aria-expanded", "false");
      sidebarModeController?.setMode("full");
      setSubjectEditMode(true);
    });
  }
  const mobileNavClose = document.getElementById("mobileNavClose");
  const mobileNavPanel = document.getElementById("mobileNavPanel");
  const subjectBackdrop = document.getElementById("sidebarSubjectBackdrop");
  const mobileSubjectsToggle = document.getElementById("mobileSubjectsToggle");
  const mobileToolsToggle = document.getElementById("mobileToolsToggle");
  const mobileSubjectsSection = document.getElementById("mobileSubjectsSection");
  const mobileToolsSection = document.getElementById("mobileToolsSection");

  quickSubjectsBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    const open = quickSubjectsMenu?.classList.toggle("open") || false;
    quickSubjectsBtn.setAttribute("aria-expanded", String(open));
  });
  quickSubjectsMenu?.addEventListener("click", (event) => event.stopPropagation());
  window.closeSubjectDrawer = closeSubjectDrawer;
  function closeSubjectDrawer() {
    mobileNavPanel?.classList.remove("open");
    subjectBackdrop?.classList.remove("show");
    hamburger?.setAttribute("aria-expanded", "false");
    mobileNavPanel?.setAttribute("aria-hidden", "true");
    document.body.classList.remove("nav-drawer-open");
  }
  function openSubjectDrawer() {
    mobileNavPanel?.classList.add("open");
    subjectBackdrop?.classList.add("show");
    hamburger?.setAttribute("aria-expanded", "true");
    mobileNavPanel?.setAttribute("aria-hidden", "false");
    document.body.classList.add("nav-drawer-open");
  }
  hamburger?.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = mobileNavPanel?.classList.contains("open");
    open ? closeSubjectDrawer() : openSubjectDrawer();
  });
  subjectBackdrop?.addEventListener("click", closeSubjectDrawer);
  mobileNavClose?.addEventListener("click", closeSubjectDrawer);
  function setMobileNavSection(section, toggle, open) {
    if (!section || !toggle) return;
    section.classList.toggle("mobile-section-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  }
  function toggleMobileNavSection(sectionName) {
    const isSubjects = sectionName === "subjects";
    const section = isSubjects ? mobileSubjectsSection : mobileToolsSection;
    const toggle = isSubjects ? mobileSubjectsToggle : mobileToolsToggle;
    const open = toggle?.getAttribute("aria-expanded") !== "true";
    setMobileNavSection(section, toggle, open);
  }
  mobileSubjectsToggle?.addEventListener("click", () => toggleMobileNavSection("subjects"));
  mobileToolsToggle?.addEventListener("click", () => toggleMobileNavSection("tools"));
  if (window.matchMedia("(max-width: 700px)").matches) {
    closeSubjectDrawer();
    setMobileNavSection(mobileToolsSection, mobileToolsToggle, false);
  } else {
    mobileNavPanel?.removeAttribute("aria-hidden");
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeSubjectDrawer();
      quickSubjectsMenu?.classList.remove("open");
      quickSubjectsBtn?.setAttribute("aria-expanded", "false");
    }
  });

  // Keep the sidebar subject pills (and launchpad subjects) in sync with any
  // database change across all tools.
  document.addEventListener("db-change", async (event) => {
    await renderSidebarSubjects();
    await renderDashboard();
    if (isCloudSyncRelevantChange(event.detail)) scheduleCloudSync();
  });

  window.addEventListener("online", scheduleCloudSync);
  window.addEventListener("pageshow", scheduleCloudSync);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scheduleCloudSync();
  });

  const unpinCancel = document.getElementById("unpinCancel");
  const unpinConfirm = document.getElementById("unpinConfirm");

  if (unpinCancel) {
    unpinCancel.addEventListener("click", hideUnpinModal);
  }
  if (unpinConfirm) {
    unpinConfirm.addEventListener("click", confirmUnpin);
  }

  // Initialize pinned tools sidebar
  await initPinnedToolsSidebar();

  // Credit today's commitment when a Memory session crosses the threshold.
  window.addEventListener(STUDY_COMPLETE_EVENT, handleStudyComplete);

  // Initialize launchpad
  await initLaunchpad();

  // Default to launchpad (no tool selected)
  showLaunchpad();

  // Logo click - return to launchpad
  const logo = document.getElementById("logo");
  if (logo) {
    logo.addEventListener("click", () => {
      returnToGlobalLaunchpad();
    });
  } else {
    // Fallback: use event delegation
    document.addEventListener("click", (e) => {
      const h2 = e.target.closest("h2");
      if (h2 && h2.id === "logo") {
        returnToGlobalLaunchpad();
      }
    });
  }

  if (authActionBtn) {
    authActionBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      startGoogleLogin();
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (isDemoWorkspaceActive()) { toast("Exit the sample workspace before signing out."); return; }
      if (logoutBtn.disabled) return;
      logoutBtn.disabled = true;

      const user = window.currentUser;
      const session = user ? getVerifiedAuthSession(user) : null;
      const token = getAuthToken();
      const mode = user ? (window.neuronetDeviceMode || getDeviceMode(user.id) || "personal") : "personal";
      const guestCleanupEligible = !!(
        user && mode === "guest" && window.neuronetAccountReady && session
      );

      // A fully activated guest session keeps its existing final-sync policy.
      // An incomplete activation is signed out without deleting its workspace.
      if (guestCleanupEligible && USE_CLOUD_SYNC) {
        clearTimeout(syncDebounceTimer);
        try { await syncNow(user); }
        catch (error) {
          console.warn("[DEVICE] Final guest-workstation sync did not complete; proceeding with local cleanup:", error.message);
        }
      }

      let mayDeleteGuestWorkspace = guestCleanupEligible;
      if (mayDeleteGuestWorkspace) {
        try {
          assertAuthSessionCurrent(session);
        } catch {
          // Another tab may have selected a different account during the final
          // sync. Preserve this workspace rather than deleting under a stale login.
          mayDeleteGuestWorkspace = false;
        }
      }

      // Invalidate this tab's activation immediately, before the logout request
      // or any database cleanup can yield to another asynchronous task.
      clearAuthToken();
      window.currentUser = null;
      window.neuronetAccountReady = false;
      window.neuronetDeviceMode = null;
      setProfileUI(null);
      setProfileDropdown(false);

      if (USE_AUTH && token) {
        try {
          await fetch(`${BACKEND}/auth/logout`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
            credentials: "omit",
            cache: "no-store"
          });
        } catch (error) {
          console.log("Logout request failed; the server token will expire automatically", error);
        }
      }

      if (user && mode === "guest" && mayDeleteGuestWorkspace) {
        try {
          await deleteCurrentAccountDatabase(user.id);
          window.location.reload();
        } catch (error) {
          console.error("[DEVICE] Guest database cleanup failed:", error);
          dialog.alert(`You have been signed out, but this browser could not remove the local guest database: ${error.message}`);
        }
      } else if (user && mode === "guest") {
        toast("You have been signed out. The local workspace was preserved because account activation or session verification was incomplete.");
      }
      logoutBtn.disabled = false;
    });
  }

  if (exportJsonBtn) {
    exportJsonBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await exportDatabaseJson();
      setProfileDropdown(false);
    });
  }

  if (importJsonBtn && importJsonInput) {
    importJsonBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      importJsonInput.click();
    });

    importJsonInput.addEventListener("change", async () => {
      const [file] = importJsonInput.files || [];
      if (!file) return;
      const confirmed = await dialog.confirm("Importing JSON will overwrite your current NeuroNet database. Continue?", "Import", "danger");
      if (!confirmed) {
        importJsonInput.value = "";
        return;
      }

      try {
        await importDatabaseJson(file);
        setProfileDropdown(false);
      } catch (error) {
        console.error("Import failed", error);
        dialog.alert(`Import failed: ${error?.message || "please check the JSON file format."}`);
      } finally {
        importJsonInput.value = "";
      }
    });
  }

  if (importDemoBtn) {
    importDemoBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      setProfileDropdown(false);
      await importDemoData();
    });
  }

  if (deleteDataBtn) {
    deleteDataBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      setProfileDropdown(false);
      try {
        await deleteAllData();
      } catch (error) {
        console.error("[DATA] Workspace deletion did not complete:", error);
        try {
          await dialog.alert(
            "Workspace deletion did not complete. If the failure happened during deletion, some collections may already have been cleared. Check the workspace and retry the deletion if necessary; restore from your backup if you need the original data."
          );
        } catch (alertError) {
          console.error("[DATA] Unable to show the deletion failure message:", alertError);
        }
      }
    });
  }

  if (themeBtn) {
    themeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setProfileDropdown(false);
      openThemeModal();
    });
  }

  if (themeGrid) {
    themeGrid.addEventListener("click", (e) => {
      const card = e.target.closest("[data-theme-id]");
      if (!card) return;
      applyTheme(card.dataset.themeId);
    });
  }

  if (modeToggle) {
    modeToggle.addEventListener("click", (e) => {
      const button = e.target.closest("[data-mode]");
      if (!button) return;
      applyMode(button.dataset.mode);
    });
  }

  // Sidebar layout is a device preference, so it belongs beside surface and
  // palette rather than inside whichever tool happened to need it first. The
  // panel asks only "always there, or on demand"; the chevron owns how wide the
  // revealed sidebar is.
  if (sidebarModeToggle && sidebarModeController) {
    for (const option of SIDEBAR_VISIBILITIES) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.sidebarVisibility = option.id;
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", "false");
      button.textContent = option.label;
      button.title = option.hint;
      sidebarModeToggle.appendChild(button);
    }
    sidebarModeToggle.addEventListener("click", (e) => {
      const button = e.target.closest("[data-sidebar-visibility]");
      if (!button) return;
      sidebarModeController.setMode(
        sidebarVisibilityMode(sidebarModeController.getMode(), button.dataset.sidebarVisibility === "shown")
      );
    });
    sidebarModeController.subscribe((mode) => {
      const shown = !isHoverMode(mode);
      sidebarModeToggle.querySelectorAll("[data-sidebar-visibility]").forEach((button) => {
        button.setAttribute("aria-checked", String(
          (button.dataset.sidebarVisibility === "shown") === shown
        ));
      });
    });
  }

  neuralToggle?.addEventListener("change", () => {
    applyNeural(neuralToggle.checked);
  });

  themeModalClose?.addEventListener("click", closeThemeModal);
  themeDone?.addEventListener("click", closeThemeModal);
  themeModal?.addEventListener("click", (e) => {
    if (e.target === themeModal) closeThemeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && themeModal?.style.display === "flex") closeThemeModal();
  });

  window.addEventListener("storage", (e) => {
    if ([AUTH_TOKEN_KEY, ACTIVE_DB_NAME_KEY, PENDING_CLOUD_RESTORE_KEY].includes(e.key)) {
      // Authentication and workspace selection are shared by every tab in this
      // browser profile. Rebuild stale tabs from the selected identity/database.
      window.neuronetAccountReady = false;
      window.currentUser = null;
      window.location.reload();
      return;
    }
    if (e.key === THEME_KEY) {
      const next = THEMES.some((theme) => theme.id === e.newValue) ? e.newValue : "forest";
      applyTheme(next, { persist: false });
    } else if (e.key === MODE_KEY) {
      applyMode(e.newValue === "light" ? "light" : "dark", { persist: false });
    } else if (e.key === NEURAL_KEY) {
      applyNeural(e.newValue !== "off", { persist: false });
    }
  });

  // A scratch preview deliberately bypasses the saved Google session without
  // deleting its token. The previous workspace remains selected for the return
  // path, and this local scratch database is never account-activated.
  const scratchPreviewAtStartup=isScratchPreviewMode()&&!pendingRestoreAtStartup;
  if(scratchPreviewAtStartup){
    window.currentUser=null;
    window.neuronetAccountReady=false;
    window.neuronetDeviceMode=null;
    setProfileUI(null);
  }
  // Start account activation only after the interface and local database are
  // ready. This must never hold the app behind a cold backend or unavailable
  // network connection.
  void (scratchPreviewAtStartup?Promise.resolve():activateAuthenticatedAccount()).finally(async()=>{
    if(pendingRestoreAtStartup)return;
    if(window.currentUser&&USE_CLOUD_SYNC&&window.neuronetInitialSyncSucceeded!==true)return;
    try{
      const [hasData,pinned]=await Promise.all([hasCurrentWorkspaceData(),getPinnedTools()]);
      await onboardingController?.openForFreshWorkspace({hasData,pinnedCount:pinned.length});
    }catch(error){console.warn("[ONBOARDING] Could not inspect the first-use workspace:",error);}
  });
});
