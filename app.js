// ДЭ-2027 09.02.06 — шпаргалка модулей 2–3 (КИМ 2027, ALT Linux, стенд с BR-FW)
(function () {
  "use strict";

  var VAR_DEFS = [
    ["DOMAIN", "Домен и DNS-суффикс", "au-team.irpo"],
    ["REALM", "Kerberos REALM (заглавами)", "AU-TEAM.IRPO"],
    ["NETBIOS", "NetBIOS-имя домена", "AU-TEAM"],
    ["PASS", "Пароль из условия", "P@ssw0rd"],
    ["TZ", "Часовой пояс площадки", "Europe/Moscow"],
    ["SSH_PORT", "Порт SSH на серверах", "2027"],
    ["SSH_UID", "UID пользователя sshuser", "2027"],
    ["EXT_DNS", "DNS пересылки (forwarder)", "77.88.8.7"],
    ["NTP_POOL", "Вышестоящий NTP (на выбор)", "ntp.ru"],
    ["OSPF_AREA", "Зона OSPF", "0"],
    ["VLAN_SRV", "VLAN 100 — HQ-SRV (≤32)", "100"],
    ["VLAN_CLI", "VLAN 200 — HQ-CLI (≤16)", "200"],
    ["VLAN_MGT", "VLAN 999 — управление (≤8)", "999"],
    ["ISP_HQ", "ISP, интерфейс к HQ-RTR", "172.16.1.1/28"],
    ["ISP_BR", "ISP, интерфейс к BR-RTR", "172.16.2.1/28"],
    ["HQ_RTR_WAN", "HQ-RTR, интерфейс к ISP", "172.16.1.2/28"],
    ["BR_RTR_WAN", "BR-RTR, интерфейс к ISP", "172.16.2.2/28"],
    ["HQ_RTR_V100", "HQ-RTR, VLAN 100 (SRV-NET)", "192.168.100.1/27"],
    ["HQ_RTR_V200", "HQ-RTR, VLAN 200 (CLI-NET)", "192.168.200.1/28"],
    ["HQ_RTR_V999", "HQ-RTR, VLAN 999 (mgmt)", "192.168.99.1/29"],
    ["HQ_SRV", "HQ-SRV", "192.168.100.2/27"],
    ["HQ_CLI", "HQ-CLI (адрес из DHCP)", "192.168.200.2/28"],
    ["DHCP_FROM", "DHCP, начало пула", "192.168.200.3"],
    ["DHCP_TO", "DHCP, конец пула", "192.168.200.14"],
    ["BR_RTR_FW", "BR-RTR, интерфейс к BR-FW (FW-NET)", "172.16.3.1/30"],
    ["BR_FW_UP", "BR-FW, интерфейс к BR-RTR", "172.16.3.2/30"],
    ["BR_FW_LAN", "BR-FW, интерфейс к BR-SRV (BR-NET)", "172.16.3.5/30"],
    ["BR_SRV", "BR-SRV", "172.16.3.6/30"],
    ["GRE_HQ", "gre1 на HQ-RTR (из 10.10.10.0/24)", "10.10.10.1/30"],
    ["GRE_BR", "gre1 на BR-RTR", "10.10.10.2/30"],
    ["RID_HQ", "OSPF router-id HQ-RTR", "1.1.1.1"],
    ["RID_BR", "OSPF router-id BR-RTR", "2.2.2.2"],
    ["RID_FW", "OSPF router-id BR-FW", "3.3.3.3"],
    ["IF_ISP_WAN", "ISP: вверх (DHCP)", "ens19"],
    ["IF_ISP_HQ", "ISP: к HQ-RTR", "ens20"],
    ["IF_ISP_BR", "ISP: к BR-RTR", "ens21"],
    ["IF_HQRTR_WAN", "HQ-RTR: к ISP", "ens20"],
    ["IF_HQRTR_LAN", "HQ-RTR: один адаптер в HQ-NET (транк)", "ens21"],
    ["IF_BRRTR_WAN", "BR-RTR: к ISP", "ens20"],
    ["IF_BRRTR_FW", "BR-RTR: к BR-FW", "ens21"],
    ["IF_BRFW_UP", "BR-FW: к BR-RTR (uplink)", "ens20"],
    ["IF_BRFW_LAN", "BR-FW: к BR-SRV (lan)", "ens21"],
    ["IF_HQSRV", "HQ-SRV: интерфейс", "ens19"],
    ["IF_HQCLI", "HQ-CLI: интерфейс", "ens19"],
    ["IF_BRSRV", "BR-SRV: интерфейс", "ens19"]
  ];

  var STORE = "de2027-vars";
  var vars = {};
  VAR_DEFS.forEach(function (d) { vars[d[0]] = d[2]; });
  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || "{}");
    Object.keys(saved).forEach(function (k) { if (k in vars) vars[k] = saved[k]; });
  } catch (e) { /* ignore */ }

  function saveVars() {
    try { localStorage.setItem(STORE, JSON.stringify(vars)); } catch (e) { /* приватный режим / file:// */ }
  }
  function clearVars() {
    try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ }
  }

  function derived() {
    vars.REALM = vars.DOMAIN.toUpperCase();
    vars.NETBIOS = vars.DOMAIN.split(".")[0].toUpperCase();
  }

  function cidr(v) {
    var m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(v || "");
    if (!m) return null;
    var ip = m[1].split(".").map(Number), p = +m[2];
    var mask = [0,1,2,3].map(function(i){ var b = Math.max(0, Math.min(8, p - i*8)); return b === 0 ? 0 : 256 - Math.pow(2, 8-b); });
    var net = ip.map(function(o,i){ return o & mask[i]; });
    return { ip: m[1], pfx: String(p), mask: mask.join("."), net: net.join("."), rev: net.slice().reverse().join(".") + ".in-addr.arpa" };
  }
  function subst(text) {
    derived();
    return text.replace(/\{\{\s*([A-Z_0-9]+)(?:\.(ip|net|mask|pfx|rev))?\s*\}\}/g, function (m, key, mod) {
      if (!(key in vars)) return m;
      var v = vars[key];
      if (!mod) return v;
      var c = cidr(v);
      return c ? c[mod] : m;
    });
  }

  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  var opened = {};
  var activeTab = "m2";
  var toastTimer = null;

  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add("hidden"); }, 1400);
  }

  function copyText(text, btn) {
    function ok() {
      toast("Скопировано");
      if (btn) {
        btn.classList.add("done");
        btn.textContent = "Скопировано";
        setTimeout(function () { btn.classList.remove("done"); btn.textContent = "Копировать"; }, 1500);
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) { toast("Не удалось скопировать"); }
      document.body.removeChild(ta);
    }
  }

  function blockHtml(b, isCheck) {
    var cls = "block" + (b.danger ? " danger" : "") + (b.manual ? " manual" : "");
    var noteCls = "block-note" + (b.danger ? " danger" : (b.manual ? " warn" : ""));
    var title = esc(b.title || (isCheck ? "Проверка" : "Команды"));
    var where = b.node ? ' <span class="where">· ' + esc(b.node) + "</span>" : "";
    var h = '<div class="' + cls + '">';
    h += '<div class="block-head"><span class="block-title">' + title + where + "</span>";
    h += '<button class="copy" type="button">Копировать</button></div>';
    h += '<pre class="code">' + esc(subst(b.code)) + "</pre>";
    if (b.note) h += '<div class="' + noteCls + '">' + esc(subst(b.note)) + "</div>";
    h += "</div>";
    return h;
  }

  function taskHtml(t) {
    var nodes = t.nodes.map(function (n) { return '<span class="badge node">' + esc(n) + "</span>"; }).join("");
    var h = '<article class="task" id="' + t.id + '">';
    h += '<div class="task-head"><h3><span class="task-num">' + t.num + "</span>" + esc(t.title) + "</h3>";
    h += '<div class="badges">' + nodes + "</div></div>";
    h += '<div class="task-body' + (opened[t.id] ? "" : " hidden") + '">';
    if (t.desc) h += '<p class="task-desc">' + esc(subst(t.desc)) + "</p>";
    t.blocks.forEach(function (b) { h += blockHtml(b, false); });
    if (t.checks && t.checks.length) {
      h += '<div class="checks"><div class="checks-title">Как проверить</div>';
      t.checks.forEach(function (c) { h += blockHtml({ title: "Проверка", node: c.node, code: c.code, note: c.note }, true); });
      h += "</div>";
    }
    h += "</div></article>";
    return h;
  }

  function infoHtml() {
    return '' +
    '<div class="info-card"><h3>Порядок работы на экзамене</h3><ul>' +
    "<li>Прочитай задание целиком, заполни панель «Мой вариант» адресами своего стенда.</li>" +
    "<li>Сделай снапшоты ВМ (особенно перед межсетевым экраном, WireGuard и действиями с доменом).</li>" +
    "<li>Порядок: ISP → HQ-RTR / BR-RTR → HQ-SRV / BR-SRV → HQ-CLI. Клиенту нужны уже работающие службы.</li>" +
    "<li>После каждого блока выполняй «Как проверить» — не копи вслепую до конца.</li>" +
    "<li>Отчёты: ФамилияУчастникаМодуль2 и ФамилияУчастникаМодуль3 на диске рабочего места.</li>" +
    "<li>Держи открытой консоль ВМ: если SSH отвалится, это единственный способ починить.</li></ul></div>" +
    '<div class="info-card"><h3>Что уже преднастроено в стенде модуля 2</h3><ul>' +
    "<li>IP-адреса, маски, шлюзы; NAT; IP-туннель; динамическая маршрутизация.</li>" +
    "<li>Пользователи sshuser (серверы) и net_admin (роутеры), порт SSH " + esc(vars.SSH_PORT) + ".</li>" +
    "<li>DHCP и DNS. У HQ-SRV два дополнительных диска по 1 ГБ.</li></ul></div>" +
    '<div class="info-card"><h3>Учётные записи и пароли (из задания)</h3><table>' +
    "<tr><th>Где</th><th>Кто</th><th>Пароль</th></tr>" +
    "<tr><td>Серверы (SSH " + esc(vars.SSH_PORT) + ")</td><td>sshuser (UID " + esc(vars.SSH_UID) + ", sudo NOPASSWD)</td><td>" + esc(vars.PASS) + "</td></tr>" +
    "<tr><td>Роутеры и BR-FW</td><td>net_admin (sudo NOPASSWD)</td><td>" + esc(vars.PASS) + "</td></tr>" +
    "<tr><td>Домен</td><td>administrator / hquser1–5</td><td>" + esc(vars.PASS) + "</td></tr>" +
    "<tr><td>СУБД testapp и БД webdb</td><td colspan=\"2\">имена/пароли — из readme.txt и dump.sql на Additional.iso (в разных редакциях КИМ отличаются)</td></tr>" +
    "<tr><td>nginx auth</td><td>WEB</td><td>" + esc(vars.PASS) + "</td></tr>" +
    "<tr><td>Кибер Бэкап</td><td>irpoadmin (организация irpo)</td><td>" + esc(vars.PASS) + "</td></tr></table></div>" +
    '<div class="info-card"><h3>Опасные шаги — только со снапшотом и консолью</h3><ul>' +
    "<li>rm -rf /var/lib/samba — уничтожает существующий домен.</li>" +
    "<li>Правила DROP на роутерах — могут отрезать управление.</li>" +
    "<li>Отключение OSPF на GRE — только после проверки соседства на gre1/tunnel1.</li>" +
    "<li>Правила DROP на BR-FW — могут отрезать BR-SRV от управления.</li>" +
    "<li>systemctl restart sshd — при опечатке в конфиге SSH пропадёт.</li>" +
    "<li>update-kernel && reboot — перезагрузка посреди работы.</li>" +
    "<li>Блоки cat &gt; файл перезаписывают файл целиком — осознанно.</li></ul></div>" +
    '<div class="info-card"><h3>Если apt-get зависает или сыплет ошибками</h3>' +
    '<pre class="code">rm -rf /var/lib/apt/lists/*\napt-get update</pre>' +
    '<p class="note">Лечит «xz: Compressed data is corrupt» и «Failed to fetch». Имена интерфейсов: ip -c a. Сеть на ALT: /etc/net/ifaces/&lt;iface&gt;/ (options, ipv4address, resolv.conf).</p></div>' +
    '<div class="info-card"><h3>Отличия от практикума (важно)</h3><ul>' +
    "<li>КИМ 2027: роутеры и BR-FW — серверная ОС на ALT Linux; проброс портов — iptables DNAT, туннель — GRE (iptun), фаервол — iptables, OSPF — FRR (vtysh).</li>" +
    "<li>BR-FW стоит между BR-RTR и BR-SRV: FW-NET 172.16.3.0/30, BR-NET 172.16.3.4/30 (адреса стенда).</li>" +
    "<li>Параметры СУБД testapp и имена переменных compose сверь с readme.txt на Additional.iso — в разных редакциях КОД они отличаются.</li>" +
    "<li>Контейнер приложения по КОД называется tespapp (опечатка в самом КОД — не исправляй).</li></ul></div>";
  }

  function renderAll() {
    derived();
    document.getElementById("tasks-m2").innerHTML = window.TASKS_M2.map(taskHtml).join("");
    document.getElementById("tasks-m3").innerHTML = window.TASKS_M3.map(taskHtml).join("");
    document.getElementById("tasks-info").innerHTML = infoHtml();
    bindCopyButtons();
    bindTaskHeads();
    applySearch(document.getElementById("search").value.trim().toLowerCase());
    buildScript();
  }

  function bindCopyButtons() {
    document.querySelectorAll(".block").forEach(function (blk) {
      var btn = blk.querySelector(".copy");
      var pre = blk.querySelector("pre.code");
      if (btn && pre) {
        btn.onclick = function () { copyText(pre.textContent + "\n", btn); };
      }
    });
  }

  function bindTaskHeads() {
    document.querySelectorAll(".task-head").forEach(function (head) {
      head.onclick = function () {
        var body = head.nextElementSibling;
        var id = head.parentElement.id;
        body.classList.toggle("hidden");
        opened[id] = !body.classList.contains("hidden");
      };
    });
  }

  function applySearch(q) {
    var pages = { m2: document.getElementById("tasks-m2"), m3: document.getElementById("tasks-m3"), info: document.getElementById("tasks-info") };
    var any = false;
    if (!q) {
      document.querySelectorAll(".task").forEach(function (el) { el.classList.remove("hidden"); });
      Object.keys(pages).forEach(function (k) { pages[k].classList.toggle("hidden", k !== activeTab); });
      document.getElementById("no-results").classList.add("hidden");
      return;
    }
    pages.info.classList.add("hidden");
    pages.m2.classList.remove("hidden");
    pages.m3.classList.remove("hidden");
    document.querySelectorAll(".task").forEach(function (el) {
      var hit = el.textContent.toLowerCase().indexOf(q) !== -1;
      el.classList.toggle("hidden", !hit);
      if (hit) {
        any = true;
        el.querySelector(".task-body").classList.remove("hidden");
      }
    });
    document.getElementById("no-results").classList.toggle("hidden", any);
  }

  // ---- Генератор скрипта на узел ----
  var NODES = ["ISP", "HQ-RTR", "BR-RTR", "BR-FW", "HQ-SRV", "BR-SRV", "HQ-CLI"];

  function buildScript() {
    var node = document.getElementById("script-node").value || "HQ-SRV";
    var all = window.TASKS_M2.concat(window.TASKS_M3);
    var out = ["#!/bin/bash",
      "# ДЭ-2027 09.02.06 — скрипт для узла " + node + " (модули 2-3, ALT Linux)",
      "# Сгенерировано шпаргалкой. Запускать от root. Перед запуском — снапшот ВМ!",
      "# Опасные и интерактивные шаги закомментированы — выполняй их вручную.",
      ""];
    all.forEach(function (t) {
      var blocks = t.blocks.filter(function (b) { return b.node && b.node.indexOf(node) !== -1; });
      if (!blocks.length) return;
      out.push("# ============================================================");
      out.push("# " + t.num + " " + t.title);
      out.push("# ============================================================");
      blocks.forEach(function (b) {
        out.push("");
        out.push("# --- " + (b.title || "Команды") + (b.node !== node ? " (для: " + b.node + ")" : "") + " ---");
        if (b.note) out.push("# ПРИМЕЧАНИЕ: " + subst(b.note).replace(/\n/g, " "));
        var code = subst(b.code);
        if (b.danger || b.manual) {
          out.push("# !!! ВЫПОЛНИТЬ ВРУЧНУЮ" + (b.danger ? " (ОПАСНО)" : " (интерактивно)") + ":");
          code.split("\n").forEach(function (l) { out.push("# " + l); });
        } else {
          out.push(code);
        }
      });
      (t.checks || []).forEach(function (c) {
        if (!c.node || c.node.indexOf(node) === -1) return;
        out.push("# --- ПРОВЕРКА: " + (c.note || "") + " ---");
        subst(c.code).split("\n").forEach(function (l) { out.push("# " + l); });
      });
      out.push("");
    });
    document.getElementById("script-out").textContent = out.join("\n");
  }

  // ---- Панель варианта ----
  function renderVars() {
    var grid = document.getElementById("vars-grid");
    grid.innerHTML = VAR_DEFS.map(function (d) {
      return '<div class="var-item"><label for="v-' + d[0] + '">' + d[1] + " (" + d[0] + ")</label>" +
        '<input id="v-' + d[0] + '" data-key="' + d[0] + '" value="' + esc(vars[d[0]]) + '"></div>';
    }).join("");
    grid.querySelectorAll("input").forEach(function (inp) {
      inp.oninput = function () {
        vars[inp.dataset.key] = inp.value;
        saveVars();
        document.getElementById("vars-saved").textContent = "Сохранено в браузере";
        renderAll();
      };
    });
  }

  // ---- Инициализация ----
  document.getElementById("btn-vars").onclick = function () {
    document.getElementById("vars-panel").classList.toggle("hidden");
  };
  document.getElementById("btn-script").onclick = function () {
    var p = document.getElementById("script-panel");
    p.classList.toggle("hidden");
    if (!p.classList.contains("hidden")) buildScript();
  };
  document.getElementById("vars-reset").onclick = function () {
    VAR_DEFS.forEach(function (d) { vars[d[0]] = d[2]; });
    clearVars();
    renderVars();
    renderAll();
    toast("Значения сброшены");
  };
  document.querySelectorAll(".tab").forEach(function (tab) {
    tab.onclick = function () {
      activeTab = tab.dataset.tab;
      document.querySelectorAll(".tab").forEach(function (t) { t.classList.toggle("active", t === tab); });
      document.getElementById("search").value = "";
      applySearch("");
    };
  });
  document.getElementById("search").oninput = function () {
    applySearch(this.value.trim().toLowerCase());
  };
  var sel = document.getElementById("script-node");
  sel.innerHTML = NODES.map(function (n) { return '<option value="' + n + '">' + n + "</option>"; }).join("");
  sel.onchange = buildScript;
  document.getElementById("script-copy").onclick = function () {
    copyText(document.getElementById("script-out").textContent + "\n", null);
  };
  document.getElementById("script-download").onclick = function () {
    var node = sel.value;
    var blob = new Blob([document.getElementById("script-out").textContent + "\n"], { type: "text/x-shellscript" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = node.toLowerCase() + "-m2m3.sh";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  renderVars();
  renderAll();
})();