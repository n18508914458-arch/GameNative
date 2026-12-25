const DEFAULT_ANNOUNCEMENT = {
  enabled: false,
  id: "welcome-1",
  title: "公告",
  body: "公告内容",
  buttonText: "",
  buttonUrl: "",
  minVersionCode: 0,
  maxVersionCode: 2147483647
};

const ADMIN_HTML = `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>GameNative 公告管理</title>
<style>
body{font:16px system-ui;max-width:680px;margin:32px auto;padding:0 16px;color:#222}
label{display:block;margin:14px 0 6px}input,textarea{box-sizing:border-box;width:100%;padding:10px;font:inherit}
textarea{min-height:130px}button{padding:10px 18px;margin:14px 8px 0 0;cursor:pointer}
small{color:#666}.row{display:flex;gap:12px}.row>div{flex:1}
</style>
<h2>GameNative 远程公告管理</h2>
<label>管理密码</label><input id="password" type="password" autocomplete="current-password">
<label><input id="enabled" type="checkbox" style="width:auto"> 启用公告</label>
<label>公告 ID（修改公告内容时建议更换）</label><input id="id">
<label>标题</label><input id="title">
<label>正文</label><textarea id="body"></textarea>
<label>按钮文字（可留空）</label><input id="buttonText">
<label>按钮链接（仅允许 HTTPS）</label><input id="buttonUrl" type="url">
<div class="row"><div><label>最低版本代码</label><input id="minVersionCode" type="number" min="0"></div>
<div><label>最高版本代码</label><input id="maxVersionCode" type="number" min="0"></div></div>
<button onclick="loadData()">读取当前公告</button><button onclick="saveData()">保存并发布</button>
<p id="status"><small>管理密码由部署者设置。不要把密码分享给他人。</small></p>
<script>
const $=id=>document.getElementById(id);
function auth(){return "Bearer "+$("password").value}
async function loadData(){try{const r=await fetch("/api/announcement");if(!r.ok)throw Error("读取失败 "+r.status);const d=await r.json();for(const k of ["id","title","body","buttonText","buttonUrl","minVersionCode","maxVersionCode"])$(k).value=d[k]??"";$("enabled").checked=!!d.enabled;$("status").textContent="已读取当前公告。"}catch(e){$("status").textContent=e.message}}
async function saveData(){try{const d={enabled:$("enabled").checked};for(const k of ["id","title","body","buttonText","buttonUrl"])d[k]=$(k).value;d.minVersionCode=Number($("minVersionCode").value||0);d.maxVersionCode=Number($("maxVersionCode").value||2147483647);if(!d.id.trim()||!d.title.trim()||!d.body.trim())throw Error("公告 ID、标题和正文不能为空");if(d.buttonUrl&&!d.buttonUrl.startsWith("https://"))throw Error("按钮链接必须以 https:// 开头");const r=await fetch("/admin/save",{method:"POST",headers:{"Authorization":auth(),"Content-Type":"application/json"},body:JSON.stringify(d)});if(!r.ok)throw Error("保存失败 "+r.status+"，请检查管理密码");$("status").textContent="保存成功，公告已发布。"}catch(e){$("status").textContent=e.message}}
</script>`;
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
    if (request.method === "GET" && url.pathname === "/") {
      return new Response(ADMIN_HTML, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
    if (request.method === "GET" && url.pathname === "/api/announcement") {
      const raw = await env.ANNOUNCEMENT.get("current");
      let data = DEFAULT_ANNOUNCEMENT;
      if (raw) { try { data = { ...DEFAULT_ANNOUNCEMENT, ...JSON.parse(raw) }; } catch {} }
      return Response.json(data, { headers });
    }
    if (request.method === "POST" && url.pathname === "/admin/save") {
      if (!env.ADMIN_PASSWORD || request.headers.get("Authorization") !== "Bearer " + env.ADMIN_PASSWORD) {
        return new Response("Unauthorized", { status: 401 });
      }
      try {
        const data = await request.json();
        if (typeof data.id !== "string" || !data.id.trim() ||
            typeof data.title !== "string" || !data.title.trim() ||
            typeof data.body !== "string" || !data.body.trim()) {
          return new Response("Invalid announcement", { status: 400 });
        }
        if (data.buttonUrl && !String(data.buttonUrl).startsWith("https://")) {
          return new Response("Only HTTPS button URLs are allowed", { status: 400 });
        }
        data.enabled = data.enabled === true;
        data.minVersionCode = Math.max(0, Number(data.minVersionCode) || 0);
        data.maxVersionCode = Math.max(data.minVersionCode, Number(data.maxVersionCode) || 2147483647);
        await env.ANNOUNCEMENT.put("current", JSON.stringify(data));
        return Response.json({ ok: true }, { headers });
      } catch { return new Response("Bad request", { status: 400 }); }
    }
    return new Response("Not found", { status: 404 });
  }
};
