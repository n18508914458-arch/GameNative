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
small{color:#666}.row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
#status{overflow-wrap:anywhere}
@media(max-width:480px){.row{grid-template-columns:1fr}body{margin:20px auto}}
</style>
<h2>GameNative 远程公告管理</h2>
<label>管理密码</label><input id="password" type="password" autocomplete="current-password">
<label><input id="enabled" type="checkbox" style="width:auto"> 启用公告</label>
<label>公告 ID（每条新公告请更换）</label><input id="id" maxlength="120">
<label>标题</label><input id="title" maxlength="120">
<label>正文</label><textarea id="body" maxlength="5000"></textarea>
<label>按钮文字（可留空）</label><input id="buttonText" maxlength="60">
<label>按钮链接（仅允许 HTTPS，可留空）</label><input id="buttonUrl" type="url" maxlength="2048">
<div class="row"><div><label>最低版本代码</label><input id="minVersionCode" type="number" min="0" step="1"></div>
<div><label>最高版本代码</label><input id="maxVersionCode" type="number" min="0" step="1"></div></div>
<button onclick="loadData()">读取当前公告</button><button onclick="saveData()">保存并发布</button>
<p id="status"><small>管理密码由部署者设置。不要把密码分享给他人。</small></p>
<script>
const $=id=>document.getElementById(id);
function auth(){return "Bearer "+$("password").value}
async function loadData(){
  try{
    const r=await fetch("/api/announcement",{cache:"no-store"});
    if(!r.ok)throw Error("读取失败（"+r.status+"）。请检查 Worker 的 KV 绑定。");
    const d=await r.json();
    for(const k of ["id","title","body","buttonText","buttonUrl","minVersionCode","maxVersionCode"])$(k).value=d[k]??"";
    $("enabled").checked=!!d.enabled;
    $("status").textContent="已读取当前公告。";
  }catch(e){$("status").textContent=e.message}
}
async function saveData(){
  try{
    const d={enabled:$("enabled").checked};
    for(const k of ["id","title","body","buttonText","buttonUrl"])d[k]=$(k).value.trim();
    d.minVersionCode=Number($("minVersionCode").value||0);
    d.maxVersionCode=Number($("maxVersionCode").value||2147483647);
    if(!d.id||!d.title||!d.body)throw Error("公告 ID、标题和正文不能为空。");
    if(d.buttonUrl&&!d.buttonUrl.startsWith("https://"))throw Error("按钮链接必须以 https:// 开头。");
    if(!Number.isSafeInteger(d.minVersionCode)||!Number.isSafeInteger(d.maxVersionCode)||d.minVersionCode<0||d.maxVersionCode<d.minVersionCode)throw Error("版本代码必须是有效的非负整数，且最高版本不能小于最低版本。");
    const r=await fetch("/admin/save",{method:"POST",headers:{"Authorization":auth(),"Content-Type":"application/json"},body:JSON.stringify(d)});
    if(r.status===401)throw Error("管理密码不正确，或尚未设置 ADMIN_PASSWORD。");
    if(!r.ok)throw Error("保存失败（"+r.status+"）。请检查 KV 绑定和 Worker 设置。");
    $("status").textContent="保存成功，公告已发布。";
  }catch(e){$("status").textContent=e.message}
}
</script>`;

export default {
  async fetch(request, env) {
    try {
    const url = new URL(request.url);
    const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

    if (request.method === "GET" && url.pathname === "/") {
      return new Response(ADMIN_HTML, {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
      });
    }

    if (request.method === "GET" && url.pathname === "/api/announcement") {
      if (!env.ANNOUNCEMENT) {
        return Response.json({ error: "KV binding ANNOUNCEMENT is not configured" }, { status: 503, headers });
      }
      try {
        const raw = await env.ANNOUNCEMENT.get("current");
        let data = DEFAULT_ANNOUNCEMENT;
        if (raw) {
          try { data = { ...DEFAULT_ANNOUNCEMENT, ...JSON.parse(raw) }; }
          catch { data = DEFAULT_ANNOUNCEMENT; }
        }
        return Response.json(data, { headers });
      } catch {
        return Response.json({ error: "Unable to read announcement" }, { status: 503, headers });
      }
    }

    if (request.method === "POST" && url.pathname === "/admin/save") {
      if (!env.ADMIN_PASSWORD || request.headers.get("Authorization") !== "Bearer " + env.ADMIN_PASSWORD) {
        return new Response("Unauthorized", { status: 401 });
      }
      if (!env.ANNOUNCEMENT) {
        return new Response("KV binding ANNOUNCEMENT is not configured", { status: 503 });
      }

      let data;
      try { data = await request.json(); }
      catch { return new Response("Invalid JSON", { status: 400 }); }

      if (typeof data.id !== "string" || !data.id.trim() || data.id.length > 120 ||
          typeof data.title !== "string" || !data.title.trim() || data.title.length > 120 ||
          typeof data.body !== "string" || !data.body.trim() || data.body.length > 5000) {
        return new Response("Invalid announcement fields", { status: 400 });
      }

      const buttonText = typeof data.buttonText === "string" ? data.buttonText.trim() : "";
      const buttonUrl = typeof data.buttonUrl === "string" ? data.buttonUrl.trim() : "";
      if (buttonText.length > 60 || buttonUrl.length > 2048) {
        return new Response("Button fields are too long", { status: 400 });
      }
      if (buttonUrl) {
        try {
          if (new URL(buttonUrl).protocol !== "https:") throw new Error("HTTPS required");
        } catch {
          return new Response("Only valid HTTPS button URLs are allowed", { status: 400 });
        }
      }

      const minVersionCode = Number(data.minVersionCode ?? 0);
      const maxVersionCode = Number(data.maxVersionCode ?? 2147483647);
      if (!Number.isSafeInteger(minVersionCode) || !Number.isSafeInteger(maxVersionCode) ||
          minVersionCode < 0 || maxVersionCode < minVersionCode) {
        return new Response("Invalid version code range", { status: 400 });
      }

      const announcement = {
        enabled: data.enabled === true,
        id: data.id.trim(),
        title: data.title.trim(),
        body: data.body.trim(),
        buttonText,
        buttonUrl,
        minVersionCode,
        maxVersionCode
      };

      try {
        await env.ANNOUNCEMENT.put("current", JSON.stringify(announcement));
        return Response.json({ ok: true }, { headers });
      } catch {
        return new Response("Unable to save announcement", { status: 500 });
      }
    }

      return new Response("Not found", { status: 404 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("GameNative announcement Worker exception:", message);
      return Response.json(
        { error: "Worker internal error", message },
        {
          status: 500,
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
        }
      );
    }
  }
};
