# 语音包与本地语音引擎（可选）

Fairy Island 的发布包**不包含** GPT-SoVITS 本体、语音权重、参考音频或 200 条预录提醒音频。

原因是体积和版权：语音权重/参考音频的权利归原声者或训练者，不能随公开包二次分发。程序只保留接口，检测到本机 `_voice-engine` 后才会启用。

## 1. 需要准备什么

```text
FairyIsland.exe 所在目录（或其上层目录）
└─ _voice-engine/
   ├─ runtime/python.exe
   ├─ engine/GPT-SoVITS-v2/
   ├─ run_api.py
   ├─ voices/
   │  ├─ catalog.json
   │  └─ fairy/
   │     ├─ model.ckpt
   │     ├─ model.pth
   │     ├─ ref.wav
   │     ├─ prompt.txt
   │     └─ meta.json
   └─ reminders/
      ├─ manifest.json
      └─ *.wav
```

- `run_api.py`：本地 TTS API 启动脚本；
- `catalog.json`：音色清单；
- `reminders/`：预生成提醒音频；没有它时生活提醒不会播放，但 App 仍可正常使用；
- 没有 `_voice-engine` 时，语音相关按钮会提示未找到引擎，不影响其他功能。

App 会从自身目录向上查找 `_voice-engine`，所以放在便携版文件夹旁边即可。

## 2. 语音包下载与来源

第三方 GPT-SoVITS 教程与模型获取说明：

- <https://github.com/Michae1o/fairy-stackchan/tree/6ddd844caeb32d8cb69e1846e489c9f212e3c1b8/voice-package>
- B 站 UP 主「白菜工厂1145号员工」：<https://space.bilibili.com/518098961>
- 原 README 给出模型网盘（约 112GB）：<https://1730154.share.123pan.cn/123pan/UHp9-kqi8H>

这些链接指向第三方资源，不是本项目分发的文件。下载前请自行确认原声/训练者授权。

**只建议个人本地使用**：不要用克隆音色冒充他人、不要商用、不要再次公开分发权重或参考音频。

## 3. 安装步骤

1. 按第三方说明准备 GPT-SoVITS v2 运行时与基础模型；
2. 把上面的 `_voice-engine` 放到 `FairyIsland.exe` 旁边；
3. 在 `voices/<id>/` 放入 `.ckpt`、`.pth`、`ref.wav` 和准确的 `prompt.txt`；
4. 生成 `voices/catalog.json`，让每项包含 `id`、`name`、`ckpt`、`pth`、`ref`、`prompt`；
5. 启动 `runtime\python.exe run_api.py`，确认 `http://127.0.0.1:9880/docs` 可访问；
6. 打开 App 的「AI 与互动 → Fairy 语音」，选择音色并试听。

## 4. 200 条提醒音频

发布包不带预录 WAV。需要的话，用自己的 Fairy 音色离线生成到 `_voice-engine/reminders/`，并生成 `manifest.json`：

```json
{
  "version": 1,
  "voice": "fairy",
  "items": [
    {
      "id": "water-01",
      "category": "water",
      "text": "主人，该喝水了。",
      "file": "water-01.wav",
      "duration": 2.8
    }
  ]
}
```

每类数量建议与发布说明一致：久坐 26、喝水 26、睡眠 22、三餐各 20、鱼油 20、镁 20、健身 26，总计 200。

没有提醒音频时，生活提醒仍然可以关闭，不影响其他功能。

## 5. 隐私

- `data/api-key.bin` 只在本机；
- `data/profile.json`、`memos.json` 只在本机；
- 语音权重、参考音频、提醒 WAV 不进入 Git 或发布包；
- App 不会把语音文件上传到 GitHub。
