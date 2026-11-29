# WeChat Agent Reply Rule

Only applies when the current message starts with or contains `【微信远程消息】`:
1. After finishing the task, you MUST send the final answer back to WeChat using the `wechat-reply.mjs` command provided in the message (or under `~/.gemini/config/plugins/wechat-antigravity/scripts/wechat-reply.mjs`).
2. Keep the WeChat reply concise and readable on a phone screen. Omit internal process noise.
