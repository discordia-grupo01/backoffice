const { app, BrowserWindow, net, session, shell } = require("electron");
const path = require("node:path");

const PRODUCTION_URL = "https://backoffice-g1.vercel.app";
const DEV_URL = "http://localhost:3000";

const APP_URL =
  process.env.BACKOFFICE_URL || (app.isPackaged ? PRODUCTION_URL : DEV_URL);
const APP_ORIGIN = new URL(APP_URL).origin;

// Chromium lo dispara cuando una navegación pisa a otra, no por falta de red.
const ERR_ABORTED = -3;

const RETRY_MS = 5000;

const APP_ID = "com.discordia.backoffice";
const ICON_PATH = path.join(__dirname, "icon.png");

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function openInBrowser(url) {
  const { protocol } = new URL(url);
  if (protocol === "https:" || protocol === "http:") {
    shell.openExternal(url);
  }
}

// El panel no usa micrófono, cámara ni notificaciones del sistema.
function setupPermissions() {
  session.defaultSession.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false),
  );
  session.defaultSession.setPermissionCheckHandler(() => false);
}

async function isAppReachable() {
  try {
    await net.fetch(APP_URL, { method: "HEAD", cache: "no-store" });
    return true;
  } catch {
    return false;
  }
}

function showOfflinePage(win) {
  win.loadFile(path.join(__dirname, "offline.html"));

  const retry = setInterval(async () => {
    if (win.isDestroyed()) {
      clearInterval(retry);
      return;
    }
    if (await isAppReachable()) {
      clearInterval(retry);
      win.loadURL(APP_URL);
    }
  }, RETRY_MS);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 940,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    icon: ICON_PATH,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once("ready-to-show", () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (originOf(url) === APP_ORIGIN) return;
    event.preventDefault();
    openInBrowser(url);
  });

  win.webContents.on(
    "did-fail-load",
    (_event, errorCode, _description, _url, isMainFrame) => {
      if (isMainFrame && errorCode !== ERR_ABORTED) {
        showOfflinePage(win);
      }
    },
  );

  win.loadURL(APP_URL);
  return win;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let mainWindow = null;

  app.setAppUserModelId(APP_ID);

  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    setupPermissions();
    mainWindow = createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createWindow();
      }
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
