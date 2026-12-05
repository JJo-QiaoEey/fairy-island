import fs from 'node:fs';
import path from 'node:path';
import { packager } from '@electron/packager';

const root = process.cwd();
const appPaths = await packager({
  dir: root,
  name: 'FairyIsland',
  executableName: 'FairyIsland',
  platform: 'win32',
  arch: 'x64',
  out: 'dist',
  overwrite: true,
  asar: false,
  prune: true,
  icon: path.join(root, 'assets', 'icon.ico'),
  appVersion: '1.1.2',
  appCopyright: 'Fairy Island contributors. Fairy / ZZZ belong to miHoYo.',
  electronVersion: '45.5.0',
  ignore: [
    /^\/dist($|\/)/,
    /^\/node_modules($|\/)/,
    /^\/scripts($|\/)/,
    /^\/data($|\/)/,
    /^\/pnpm-lock\.yaml$/,
    /^\/page\.png$/,
    /^\/_/,
    /^\/\.git($|\/)/,
  ],
  win32metadata: {
    CompanyName: 'Fairy Island',
    FileDescription: 'Fairy Ⅲ 灵动岛 · Windows 桌面任务栏替身',
    OriginalFilename: 'FairyIsland.exe',
    ProductName: 'Fairy Island',
    InternalName: 'FairyIsland',
  },
});

for (const appPath of appPaths) {
  const guide = `Fairy Ⅲ 灵动岛 v1.1.2
================

1. 双击 FairyIsland.exe 运行。
2. 约 1 秒后任务栏隐藏，顶部出现 Fairy 眼徽 + 时间的灵动岛。
3. 单击时间，或按 Ctrl+Alt+0（主键盘/小键盘均可）展开面板；Esc 收起。
4. 单按 Win：唤出任务栏和开始菜单；再按 Win、按 Esc 或点击桌面空白处收起。
5. 按住收缩态左侧拖动点：移动灵动岛；设置里有“复位位置”。
6. 设置 → AI 与互动：可填 DeepSeek Key、调整互动频率、开关前台感知、编辑画像与备忘录。
7. 程序目录下 data\\ 保存设置、画像、备忘录、运行状态与 Chromium 缓存；删除可恢复默认。
8. 设置里可切换 Fairy / 系统 / 白昼 / 紫夜 四套完整配色。

退出请在“灵动岛 → 设置 → 退出并恢复任务栏”。
如果任务栏意外保持隐藏，执行 bin\\FairyIsland.Shell.exe restore。

Fairy / 《绝区零》相关角色与商标归 miHoYo 所有；本工具为非官方、非商业桌面美化项目。
完整说明：README.md
`;
  fs.writeFileSync(path.join(appPath, '使用说明.txt'), `\uFEFF${guide}`, 'utf8');
  console.log(`packaged: ${appPath}`);
}
