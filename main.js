const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow = null;
let nextProcess = null;

const PORT = 4603;
const URL = `http://localhost:${PORT}`;
const isDev = !app.isPackaged;

/** #19: 启动 Next server（打包模式下）*/
function createNextServer() {
  if (isDev) return Promise.resolve();
  return new Promise((resolve) => {
    console.log('Starting Next.js server in production mode...');
    nextProcess = spawn(
      process.execPath,
      [path.join(__dirname, 'node_modules/next/dist/bin/next'), 'start', '--port', PORT],
      { env: { ...process.env, ELECTRON_RUN_AS_NODE: 1 } },
    );
    nextProcess.stdout.on('data', (data) => {
      const msg = data.toString();
      console.log(`[Next] ${msg}`);
      if (msg.includes('Ready in')) setTimeout(resolve, 500);
    });
    nextProcess.stderr.on('data', (data) => console.error(`[Next Error] ${data.toString()}`));
  });
}
function stopNextServer() { if (nextProcess) nextProcess.kill(); }

/** 主窗口：PS 风格专业窗口（1440×900 默认，全键盘快捷键交给 web） */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#313131',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  mainWindow.loadURL(URL);
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // 外链在系统浏览器打开
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

/** 原生菜单 — 作为 Web 菜单的补充，提供系统级 File/Edit/View/Window */
function buildNativeMenu() {
  const isMac = process.platform === 'darwin';
  const reload = (cmd) => () => mainWindow?.webContents.send('ps-menu', cmd);

  const template = [
    ...(isMac ? [{
      label: 'SUPERART',
      submenu: [
        { label: '关于 SUPERART', role: 'about' },
        { type: 'separator' },
        { label: '偏好…', accelerator: 'Cmd+,', click: reload('preferences') },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    }] : []),
    {
      label: '文件',
      submenu: [
        { label: '新项目', accelerator: 'CmdOrCtrl+N', click: reload('new-project') },
        { label: '打开项目…', accelerator: 'CmdOrCtrl+O', click: reload('open-project') },
        { type: 'separator' },
        { label: '导出…', accelerator: 'CmdOrCtrl+E', click: reload('export') },
        { label: '下载当前画布', accelerator: 'CmdOrCtrl+S', click: reload('download') },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', accelerator: 'CmdOrCtrl+Z', click: reload('undo') },
        { label: '重做', accelerator: 'CmdOrCtrl+Shift+Z', click: reload('redo') },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '隐藏/显示所有面板', accelerator: 'Tab', click: reload('toggle-panels') },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: '窗口',
      role: 'windowMenu',
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '快捷键一览',
          click: reload('help-shortcuts'),
        },
        {
          label: '在浏览器打开',
          click: () => shell.openExternal(URL),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(async () => {
  buildNativeMenu();
  if (isDev) {
    createWindow();
  } else {
    await createNextServer();
    createWindow();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  stopNextServer();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => stopNextServer());
