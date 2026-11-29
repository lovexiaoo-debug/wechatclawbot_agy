---
name: wechat-reply
description: Send text, images, or files back to the active WeChat user after handling a 【微信远程消息】 request.
---

# WeChat Reply Workflow

When handling a user turn prefixed with `【微信远程消息】`:

1. Complete the user's request within the current conversation context.
2. Write a concise, mobile-friendly final response (plain text or light formatting, no internal script logs or raw file paths unless asked) to `%USERPROFILE%\.wechat-antigravity\last-reply.txt`.
3. Send the response back to WeChat by running:
   ```powershell
   node "$env:USERPROFILE\.gemini\config\plugins\wechat-antigravity\scripts\wechat-reply.mjs" --text-file "$env:USERPROFILE\.wechat-antigravity\last-reply.txt"
   ```
4. If the user asked for an image or generated file, append `--file "<absolute-path>"`.
