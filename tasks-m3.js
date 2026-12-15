// Модуль 3. Эксплуатация объектов сетевой инфраструктуры (КОД 09.02.06-1-2026)
// Маршрутизаторы — ALT Linux: WireGuard + FRR вместо EcoRouter IPsec, iptables вместо filter-map.
window.TASKS_M3 = [
{
  id: "m3t1", num: "3.1", title: "Импорт пользователей в домен из users.csv",
  nodes: ["BR-SRV"],
  desc: "Файл Users.csv на Additional.iso. Пользователи импортируются со своими паролями и атрибутами, вход на HQ-CLI должен работать.",
  blocks: [
    { title: "Подготовка файла", node: "BR-SRV",
      note: "Имя файла может быть Users.csv или users.csv — проверь ls /mnt. Если первая строка — заголовок, удали её: sed -i 1d /root/Users_fixed.csv.",
      code:
`mount /dev/sr0 /mnt
cp /mnt/Users.csv /root/
iconv -f UTF-8 -t UTF-8//IGNORE /root/Users.csv > /root/Users_fixed.csv` },
    { title: "Скрипт import.sh и запуск", node: "BR-SRV",
      note: "Логин = первая буква имени + фамилия в нижнем регистре. Скрипт создаёт OU и переносит пользователей.",
      code:
`cat > /root/import.sh <<'SCRIPT'
#!/bin/bash
while IFS=';' read -r first last role phone ou street zip city country pass; do
    username="\${first:0:1}\$last"
    samba-tool user create "\${username,,}" "\$pass" --given-name="\$first" --surname="\$last" --job-title="\$role" --telephone-number="\$phone"
    [[ -n "\$ou" ]] && samba-tool ou create "OU=\$ou" 2>/dev/null
    [[ -n "\$ou" ]] && samba-tool user move "\${username,,}" "OU=\$ou" 2>/dev/null
done < /root/Users_fixed.csv
SCRIPT
bash /root/import.sh` }
  ],
  checks: [
    { node: "BR-SRV", code:
`samba-tool user list
samba-tool ou list` },
    { node: "HQ-CLI", note: "Войди импортированным пользователем в сеанс. Для ADMC сначала билет Kerberos:",
      code:
`kinit administrator@{{REALM}}
admc` }
  ]
},
{
  id: "m3t2", num: "3.2", title: "Центр сертификации ГОСТ: сертификаты веб-серверам, HTTPS без предупреждений",
  nodes: ["HQ-SRV", "ISP", "HQ-CLI"],
  desc: "ГОСТ-алгоритмы, сертификаты серверов на 30 дней, доверие на HQ-CLI, nginx на ISP переводится на https.",
  blocks: [
    { title: "ЦС и сертификаты (ГОСТ 2012, 256)", node: "HQ-SRV",
      note: "Сертификат ЦС — 90 дней, серверов — 30. -subj избавляет от интерактивных вопросов; CN должен совпадать с именем сайта.",
      code:
`control openssl-gost enabled
mkdir -p /root/ca && cd /root/ca
openssl genpkey -algorithm gost2012_256 -pkeyopt paramset:TCB -out ca.key
openssl req -new -x509 -md_gost12_256 -days 90 -key ca.key -out ca.crt -subj "/CN=AU-TEAM CA"
openssl genpkey -algorithm gost2012_256 -pkeyopt paramset:A -out web.{{DOMAIN}}.key
openssl req -new -md_gost12_256 -key web.{{DOMAIN}}.key -out web.{{DOMAIN}}.csr -subj "/CN=web.{{DOMAIN}}"
openssl x509 -req -in web.{{DOMAIN}}.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out web.{{DOMAIN}}.crt -days 30
openssl genpkey -algorithm gost2012_256 -pkeyopt paramset:A -out docker.{{DOMAIN}}.key
openssl req -new -md_gost12_256 -key docker.{{DOMAIN}}.key -out docker.{{DOMAIN}}.csr -subj "/CN=docker.{{DOMAIN}}"
openssl x509 -req -in docker.{{DOMAIN}}.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out docker.{{DOMAIN}}.crt -days 30` },
    { title: "Передача ключей и сертификатов на ISP", node: "HQ-SRV",
      note: "scp спросит пароль root на ISP.",
      code: `scp /root/ca/*.key /root/ca/*.crt root@{{ISP_HQ}}:/etc/nginx/` },
    { title: "nginx: HTTPS с ГОСТ", node: "ISP",
      code:
`cat > /etc/nginx/sites-available.d/default.conf <<'EOF'
server {
    listen 80;
    server_name web.{{DOMAIN}} docker.{{DOMAIN}};
    return 301 https://$host$request_uri;
}
server {
    listen 443 ssl;
    server_name web.{{DOMAIN}};
    ssl_certificate /etc/nginx/web.{{DOMAIN}}.crt;
    ssl_certificate_key /etc/nginx/web.{{DOMAIN}}.key;
    ssl_ciphers GOST2012-KUZNYECHIK-KUZNYECHIKOMAC;
    ssl_protocols TLSv1.2;
    ssl_prefer_server_ciphers on;
    location / {
        proxy_pass http://{{HQ_WAN}}:8080;
        proxy_set_header Host $host;
        auth_basic "Authorized access";
        auth_basic_user_file /etc/nginx/.htpasswd;
    }
}
server {
    listen 443 ssl;
    server_name docker.{{DOMAIN}};
    ssl_certificate /etc/nginx/docker.{{DOMAIN}}.crt;
    ssl_certificate_key /etc/nginx/docker.{{DOMAIN}}.key;
    ssl_ciphers GOST2012-KUZNYECHIK-KUZNYECHIKOMAC;
    ssl_protocols TLSv1.2;
    ssl_prefer_server_ciphers on;
    location / {
        proxy_pass http://{{BR_WAN}}:8080;
        proxy_set_header Host $host;
    }
}
EOF
nginx -t && systemctl reload nginx` },
    { title: "Доверие сертификату ЦС на клиенте", node: "HQ-CLI",
      code:
`scp root@{{HQ_SRV}}:/root/ca/ca.crt /etc/pki/ca-trust/source/anchors/
update-ca-trust` },
    { title: "КриптоПро CSP (ГОСТ в браузере)", node: "HQ-CLI", manual: true,
      note: "Скачай КриптоПро CSP 5 для Linux (версия с графикой), распакуй и запусти: bash linux-amd64/install_gui.sh. При установке отметь «Копировать корневые сертификаты». Проверь сертификат ЦС в «Инструменты работы с криптографией → Сертификаты»; если нет — добавь вручную из /home/user. В Яндекс Браузере при первом заходе согласись на ГОСТ-алгоритмы.",
      code: `bash linux-amd64/install_gui.sh` }
  ],
  checks: [
    { node: "HQ-CLI", note: "В выводе s_client — cipher GOST2012-KUZNYECHIK…, Verify return code: 0 (ok). В браузере https://web.{{DOMAIN}} и https://docker.{{DOMAIN}} — без предупреждений.",
      code:
`openssl s_client -connect web.{{DOMAIN}}:443
openssl s_client -connect docker.{{DOMAIN}}:443` }
  ]
},
{
  id: "m3t3", num: "3.3", title: "Шифрованный туннель HQ↔BR: WireGuard + OSPF (ALT)",
  nodes: ["HQ-RTR", "BR-RTR"],
  desc: "КОД разрешает выбрать ПО (обоснуй в отчёте: WireGuard — в ядре Linux, простой, быстрый). Заменяем GRE на WireGuard, OSPF переносим на wg0. Адреса туннеля сохраняем — маршрутизация не ломается. Альтернатива: strongSwan (GRE over IPsec) или OpenVPN.",
  blocks: [
    { title: "Установка и ключи", node: "HQ-RTR и BR-RTR",
      note: "Выполни на ОБОИХ роутерах, затем обменяйся публичными ключами (вывод cat).",
      code:
`apt-get update && apt-get install -y wireguard-tools
mkdir -p /etc/wireguard && cd /etc/wireguard
umask 077
wg genkey | tee private.key | wg pubkey > public.key
cat public.key` },
    { title: "Публичный ключ соседа", node: "HQ-RTR и BR-RTR", manual: true,
      note: "Вставь публичный ключ ДРУГОГО роутера (из вывода cat public.key на соседе).",
      code: `echo 'ВСТАВЬ_ПУБЛИЧНЫЙ_КЛЮЧ_СОСЕДА' > /etc/wireguard/peer.pub` },
    { title: "Конфигурация wg0", node: "HQ-RTR",
      note: "Table = off — чтобы wg-quick не перехватывал маршрут по умолчанию. AllowedIPs включает multicast 224.0.0.0/24 — нужен для OSPF.",
      code:
`cat > /etc/wireguard/wg0.conf <<EOF
[Interface]
Address = {{TUN_HQ}}/30
ListenPort = {{WG_PORT}}
PrivateKey = $(cat /etc/wireguard/private.key)
Table = off
MTU = 1360

[Peer]
PublicKey = $(cat /etc/wireguard/peer.pub)
Endpoint = {{BR_WAN}}:{{WG_PORT}}
AllowedIPs = {{TUN_NET}}, 224.0.0.0/24
PersistentKeepalive = 25
EOF
systemctl enable --now wg-quick@wg0` },
    { title: "Конфигурация wg0", node: "BR-RTR",
      code:
`cat > /etc/wireguard/wg0.conf <<EOF
[Interface]
Address = {{TUN_BR}}/30
ListenPort = {{WG_PORT}}
PrivateKey = $(cat /etc/wireguard/private.key)
Table = off
MTU = 1360

[Peer]
PublicKey = $(cat /etc/wireguard/peer.pub)
Endpoint = {{HQ_WAN}}:{{WG_PORT}}
AllowedIPs = {{TUN_NET}}, 224.0.0.0/24
PersistentKeepalive = 25
EOF
systemctl enable --now wg-quick@wg0` },
    { title: "OSPF по новому туннелю (FRR)", node: "HQ-RTR и BR-RTR",
      note: "Сначала проверь ping по туннелю и соседство OSPF на wg0 — и только потом убирай OSPF с GRE. Если в стенде OSPF задан через «network … area 0» под router ospf — удали старую сеть туннеля там же.",
      code:
`ping -c 3 {{TUN_BR}}   # на BR-RTR: ping {{TUN_HQ}}
vtysh <<'EOF'
configure terminal
interface wg0
 ip ospf area 0.0.0.0
 ip ospf network point-to-point
exit
router ospf
 no passive-interface wg0
exit
end
write memory
EOF
vtysh -c "show ip ospf neighbor"` },
    { title: "Отключение OSPF на старом GRE", node: "HQ-RTR и BR-RTR", danger: true, manual: true,
      note: "ОПАСНО: делай только после того, как соседство OSPF поднялось на wg0 и маршруты видны. Имя GRE-интерфейса посмотри в ip a (gre1/gre0/tun0). Работай с консоли ВМ, не по SSH через туннель.",
      code:
`vtysh
configure terminal
interface gre1
 no ip ospf area
exit
end
write memory
exit
vtysh -c "show ip route ospf"` }
  ],
  checks: [
    { node: "HQ-RTR", note: "handshake свежий, OSPF-сосед Full, сети BR видны через wg0. Сети офисов пингуются друг из друга.",
      code:
`wg show
vtysh -c "show ip ospf neighbor"
vtysh -c "show ip route ospf"
ping -c 3 {{BR_SRV}}` }
  ]
},
{
  id: "m3t4", num: "3.4", title: "Межсетевой экран на роутерах: разрешить нужное, запретить остальное извне",
  nodes: ["HQ-RTR", "BR-RTR"],
  desc: "Разрешены http, https, dns, ntp, icmp + служебные (SSH {{SSH_PORT}}, 8080, WireGuard). Остальные подключения из сети ISP во внутреннюю сеть запрещены. На ALT — iptables по WAN-интерфейсу.",
  blocks: [
    { title: "Правила HQ-RTR", node: "HQ-RTR", danger: true,
      note: "ОПАСНО: последнее правило DROP отрежет всё лишнее со стороны ISP. Работай с консоли ВМ, сделай снапшот. Проверь имена интерфейсов (ip -c a) и что правила стоят ДО запрещающих: iptables -L -n --line-numbers. Туннель wg0 доверенный — по нему ходят OSPF и логи.",
      code:
`iptables -A INPUT -i {{WAN_IF}} -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -p icmp -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -p udp --dport {{WG_PORT}} -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -p tcp -m multiport --dports 80,443,8080,{{SSH_PORT}} -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -p udp -m multiport --dports 53,123 -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -p tcp --dport 53 -j ACCEPT
iptables -A INPUT -i wg0 -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -j DROP
iptables -A FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -A FORWARD -o {{WAN_IF}} -j ACCEPT
iptables -A FORWARD -i wg0 -j ACCEPT
iptables -A FORWARD -i {{WAN_IF}} -d {{HQ_SRV}} -p tcp -m multiport --dports 80,{{SSH_PORT}} -j ACCEPT
iptables -A FORWARD -i {{WAN_IF}} -j DROP
iptables-save > /etc/sysconfig/iptables
systemctl enable --now iptables` },
    { title: "Правила BR-RTR", node: "BR-RTR", danger: true,
      code:
`iptables -A INPUT -i {{WAN_IF}} -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -p icmp -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -p udp --dport {{WG_PORT}} -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -p tcp -m multiport --dports 80,443,8080,{{SSH_PORT}} -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -p udp -m multiport --dports 53,123 -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -p tcp --dport 53 -j ACCEPT
iptables -A INPUT -i wg0 -j ACCEPT
iptables -A INPUT -i {{WAN_IF}} -j DROP
iptables -A FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -A FORWARD -o {{WAN_IF}} -j ACCEPT
iptables -A FORWARD -i wg0 -j ACCEPT
iptables -A FORWARD -i {{WAN_IF}} -d {{BR_SRV}} -p tcp -m multiport --dports 8080,{{SSH_PORT}} -j ACCEPT
iptables -A FORWARD -i {{WAN_IF}} -j DROP
iptables-save > /etc/sysconfig/iptables
systemctl enable --now iptables` }
  ],
  checks: [
    { node: "HQ-CLI", note: "Интернет и сайты работают, SSH через проброс работает. С ISP произвольный порт (например 23) — не отвечает.",
      code:
`ping -c 3 77.88.8.7
curl -I https://web.{{DOMAIN}}
curl -I http://docker.{{DOMAIN}}` },
    { node: "ISP", code:
`curl -m 5 -I http://{{HQ_WAN}}:8080
nc -zv -w 5 {{HQ_WAN}} 23` }
  ]
},
{
  id: "m3t5", num: "3.5", title: "Принт-сервер CUPS: виртуальный PDF-принтер",
  nodes: ["HQ-SRV", "HQ-CLI"],
  desc: "CUPS + cups-pdf на HQ-SRV, на HQ-CLI принтер по умолчанию.",
  blocks: [
    { title: "Установка и публикация", node: "HQ-SRV",
      code:
`apt-get update && apt-get install -y cups cups-pdf
systemctl enable --now cups` },
    { title: "Удалённый доступ к CUPS", node: "HQ-SRV", manual: true,
      note: "vim /etc/cups/cupsd.conf: замени «Listen localhost:631» на «Port 631» и допиши Allow all в секции ниже. Затем systemctl restart cups. Управление — https://hq-srv:631/admin/ (root / пароль root).",
      code:
`<Location />
  Order allow,deny
  Allow all
</Location>
<Location /admin>
  AuthType Default
  Require user @SYSTEM
  Allow all
</Location>
<Location /admin/conf>
  AuthType Default
  Require user @SYSTEM
  Allow all
</Location>` },
    { title: "Подключение принтера на клиенте", node: "HQ-CLI",
      note: "Или через GUI: Параметры системы → Принтеры → добавить ipp://hq-srv:631/printers/Cups-PDF.",
      code:
`lpadmin -p PDF -E -v ipp://hq-srv:631/printers/Cups-PDF -m everywhere
lpoptions -d PDF` }
  ],
  checks: [
    { node: "HQ-CLI", note: "PDF — принтер по умолчанию; тестовая печать создаёт PDF на сервере.",
      code:
`lpstat -p -d
echo "test print" | lp -d PDF` },
    { node: "HQ-SRV", code: `ls -l /var/spool/cups-pdf/ANONYMOUS/` }
  ]
},
{
  id: "m3t6", num: "3.6", title: "rsyslog: сбор логов в /opt + ротация",
  nodes: ["HQ-SRV", "BR-SRV", "HQ-RTR", "BR-RTR"],
  desc: "Сервер — HQ-SRV (не клиент самому себе!). Клиенты: HQ-RTR, BR-RTR, BR-SRV. Приоритет не ниже warning, поддиректории /opt по именам машин. Ротация: еженедельно, сжатие, minsize 10M.",
  blocks: [
    { title: "Сервер сбора", node: "HQ-SRV",
      note: "Проверь, что в /etc/rsyslog.conf подключён каталог /etc/rsyslog.d/*.conf (строка IncludeConfig). Если нет — впиши блок прямо в /etc/rsyslog.conf.",
      code:
`apt-get install -y rsyslog
mkdir -p /opt/hq-rtr /opt/br-rtr /opt/br-srv
cat > /etc/rsyslog.d/10-collector.conf <<'EOF'
module(load="imudp")
module(load="imtcp")
input(type="imudp" port="514")
input(type="imtcp" port="514")
if $fromhost-ip == '{{HQ_GW}}' or $fromhost-ip == '{{TUN_HQ}}' then {
    *.warn /opt/hq-rtr/router.log
    stop
}
if $fromhost-ip == '{{TUN_BR}}' or $fromhost-ip == '{{BR_GW}}' then {
    *.warn /opt/br-rtr/router.log
    stop
}
if $fromhost-ip == '{{BR_SRV}}' then {
    *.warn /opt/br-srv/server.log
    stop
}
EOF
systemctl enable --now rsyslog
systemctl restart rsyslog` },
    { title: "Клиенты: BR-SRV, HQ-RTR, BR-RTR (ALT)", node: "BR-SRV, HQ-RTR, BR-RTR",
      note: "Выполни на КАЖДОЙ из трёх машин. @@ — TCP (сервер слушает и TCP, и UDP). На EcoRouter было бы: rsyslog host {{HQ_SRV}}.",
      code:
`apt-get install -y rsyslog
echo '*.warn @@{{HQ_SRV}}:514' > /etc/rsyslog.d/10-forward.conf
systemctl enable --now rsyslog
systemctl restart rsyslog` },
    { title: "Ротация логов", node: "HQ-SRV",
      note: "На ALT logrotate обычно запускается из /etc/cron.daily/logrotate — проверь, что файл есть. minsize 10M + weekly: ротация раз в неделю, но только если лог ≥ 10 МБ.",
      code:
`apt-get install -y logrotate
cat > /etc/logrotate.d/exam-collector <<'EOF'
/opt/hq-rtr/*.log
/opt/br-rtr/*.log
/opt/br-srv/*.log
{
    weekly
    compress
    minsize 10M
    missingok
    notifempty
}
EOF` }
  ],
  checks: [
    { node: "BR-SRV", code: `logger -p user.warn "exam test from br-srv"` },
    { node: "HQ-SRV", note: "Сообщение должно появиться в /opt/br-srv/server.log. Ротация — без ошибок в конце вывода.",
      code:
`tail -n 5 /opt/br-srv/server.log
logrotate -d /etc/logrotate.conf` }
  ]
},
{
  id: "m3t7", num: "3.7", title: "Мониторинг: Prometheus + Grafana, http://mon.au-team.irpo",
  nodes: ["HQ-SRV", "BR-SRV", "HQ-CLI"],
  desc: "Мониторим HQ-SRV и BR-SRV: ЦП, ОП, диск. Вход admin / {{PASS}}. Доступ только из сетей HQ, без внешнего доступа (порты 3000/9090 наружу НЕ пробрасываем).",
  blocks: [
    { title: "Установка", node: "HQ-SRV",
      code:
`apt-get install -y grafana prometheus prometheus-node_exporter
systemctl enable --now grafana-server prometheus prometheus-node_exporter` },
    { title: "Экспортер на BR-SRV", node: "BR-SRV",
      code:
`apt-get install -y prometheus-node_exporter
systemctl enable --now prometheus-node_exporter` },
    { title: "Targets в prometheus.yml", node: "HQ-SRV", manual: true,
      note: "vim /etc/prometheus/prometheus.yml — в секции job_name: 'prometheus' замени targets на:",
      code:
`    static_configs:
      - targets: ['localhost:9090','hq-srv:9100','br-srv:9100']` },
    { title: "DNS-запись mon (на контроллере домена)", node: "BR-SRV",
      code:
`samba-tool dns add 127.0.0.1 {{DOMAIN}} mon A {{HQ_SRV}} -U administrator --password='{{PASS}}'
systemctl restart prometheus` },
    { title: "mon.{{DOMAIN}}:80 → Grafana:3000 (apache на HQ-SRV)", node: "HQ-SRV",
      note: "Apache уже стоит с модуля 2. Require ip — доступ только из сетей HQ и localhost.",
      code:
`a2enmod proxy proxy_http
cat > /etc/httpd2/conf/sites-available/mon.conf <<'EOF'
<VirtualHost *:80>
    ServerName mon.{{DOMAIN}}
    ProxyPreserveHost On
    ProxyPass / http://127.0.0.1:3000/
    ProxyPassReverse / http://127.0.0.1:3000/
    <Location />
        Require ip 127.0.0.1 {{HQ_NET}} {{CLI_NET}}
    </Location>
</VirtualHost>
EOF
a2ensite mon
systemctl restart httpd2` },
    { title: "Настройка Grafana (GUI)", node: "HQ-CLI", manual: true,
      note: "1) http://hq-srv:3000 → admin/admin → смени пароль на {{PASS}}. 2) Data sources → Prometheus → URL http://localhost:9090 → Save & Test. 3) Dashboards → Import → ID 11074 → Load → источник Prometheus. На дашборде видны ЦП, ОП и диск обеих машин.",
      code: `# http://hq-srv:3000  (admin / {{PASS}})` }
  ],
  checks: [
    { node: "HQ-CLI", note: "mon открывается без порта; оба экспортера UP.",
      code:
`curl -I http://mon.{{DOMAIN}}
curl -s http://hq-srv:9090/api/v1/targets | grep -o '"health":"[a-z]*"'` }
  ]
},
{
  id: "m3t8", num: "3.8", title: "Инвентаризация Ansible: имя + IP в /etc/ansible/PC-INFO",
  nodes: ["BR-SRV"],
  desc: "Плейбук собирает имя и IP машин HQ-SRV и HQ-CLI, отчёты .yml по имени компьютера. Заготовка плейбука есть на Additional.iso в директории playbook.",
  blocks: [
    { title: "Плейбук", node: "BR-SRV",
      code:
`mkdir -p /etc/ansible/PC-INFO
cat > /etc/ansible/get_hostname_address.yml <<'EOF'
- name: Get_hostname
  hosts: hq-srv,hq-cli
  tasks:
    - name: Save hostname ip
      copy:
        dest: /etc/ansible/PC-INFO/{{ ansible_hostname }}.yml
        content: |
          Hostname: {{ ansible_hostname }}
          IP_Address: {{ ansible_default_ipv4.address }}
      delegate_to: localhost
EOF
cd /etc/ansible && ansible-playbook get_hostname_address.yml` }
  ],
  checks: [
    { node: "BR-SRV", note: "Два файла по именам машин, внутри Hostname и IP_Address.",
      code:
`ls -l /etc/ansible/PC-INFO/
cat /etc/ansible/PC-INFO/*.yml` }
  ]
},
{
  id: "m3t9", num: "3.9", title: "fail2ban: защита SSH (3 попытки → бан 1 минута)",
  nodes: ["HQ-SRV"],
  desc: "Порт {{SSH_PORT}}, maxretry 3, bantime 1m. Логи sshd должны попадать в /var/log/auth.log.",
  blocks: [
    { title: "Установка и логи", node: "HQ-SRV",
      code:
`apt-get install -y fail2ban iptables
sed -i -E 's/^#?SyslogFacility.*/SyslogFacility AUTHPRIV/; s/^#?LogLevel.*/LogLevel INFO/' /etc/openssh/sshd_config
echo 'authpriv.* /var/log/auth.log' > /etc/rsyslog.d/00-auth.conf
systemctl restart rsyslog` },
    { title: "Jail и запуск", node: "HQ-SRV", danger: true,
      note: "restart sshd: держи консоль ВМ открытой — если в конфиге опечатка, SSH отвалится. Порт {{SSH_PORT}} уже преднастроен стендом, не меняй его.",
      code:
`cat > /etc/fail2ban/jail.local <<'EOF'
[sshd]
enabled = true
port = {{SSH_PORT}}
logpath = /var/log/auth.log
maxretry = 3
bantime = 1m
findtime = 10m
EOF
systemctl restart sshd
systemctl enable --now fail2ban` }
  ],
  checks: [
    { node: "BR-SRV", note: "3 неверных попытки входа (пароль любой неверный):",
      code:
`ssh -p {{SSH_PORT}} nobody@{{HQ_SRV}}
ssh -p {{SSH_PORT}} nobody@{{HQ_SRV}}
ssh -p {{SSH_PORT}} nobody@{{HQ_SRV}}` },
    { node: "HQ-SRV", note: "IP BR-SRV в бане; через минуту разбанится сам. Быстрый разбан:",
      code:
`fail2ban-client status sshd
fail2ban-client unban {{BR_SRV}}` }
  ]
},
{
  id: "m3t10", num: "3.10", title: "Резервное копирование: Кибер Бэкап (HQ-SRV → HQ-CLI)",
  nodes: ["HQ-SRV", "HQ-CLI"],
  desc: "Организация irpo, админ irpoadmin / {{PASS}}. Узел хранилища — HQ-CLI (/backup). Планы: /etc целиком и БД webdb (mysql). Оба плана выполнить.",
  blocks: [
    { title: "Обновление ядра", node: "HQ-SRV", danger: true, manual: true,
      note: "ОПАСНО: перезагрузка посреди работы. Делай отдельно, до установки агента. Версии kernel-source/headers должны совпадать с uname -r после обновления.",
      code:
`update-kernel && reboot` },
    { title: "Зависимости для сборки модулей", node: "HQ-SRV",
      note: "Здесь пример для ядра 6.12 — подставь свою версию (uname -r).",
      code:
`apt-get update
apt-get install -y kernel-source-6.12 kernel-headers-modules-6.12 gcc make` },
    { title: "Установщик Кибер Бэкап", node: "HQ-SRV", manual: true,
      note: "Образ с установщиком — отдельный CD (/dev/sr1, проверь lsblk). В установщике выбери: Management Server, Agent for Linux, Agent for MySQL/MariaDB.",
      code:
`mount /dev/sr1 /mnt
bash /mnt/CyberBackup_18_64-bit.x86_64` },
    { title: "Агент и узел хранилища на HQ-CLI", node: "HQ-CLI", manual: true,
      note: "В установщике выбери: Agent for Linux, Storage Node. При регистрации укажи сервер управления hq-srv.",
      code:
`mount /dev/sr0 /mnt
bash /mnt/CyberBackup_18_64-bit.x86_64
mkdir -p /backup` },
    { title: "Учётная запись irpoadmin", node: "HQ-SRV",
      code:
`useradd -m irpoadmin
echo 'irpoadmin:{{PASS}}' | chpasswd` },
    { title: "Веб-консоль и планы (GUI)", node: "HQ-CLI", manual: true,
      note: "1) http://hq-srv:9877 → вход root (пароль root HQ-SRV). 2) Настройки → Учётные записи: создай подразделение irpo, в нём пользователя irpoadmin с правами администратора. 3) Войди как irpoadmin. 4) Узел хранилища HQ-CLI: устройство хранения — директория /backup. 5) План 1: файлы/папки → /etc со всеми поддиректориями → хранилище HQ-CLI. 6) План 2: базы данных → MySQL/MariaDB → webdb (учётные данные {{WEB_USER}} / {{PASS}}) → хранилище HQ-CLI. 7) Запусти оба плана («Создать резервную копию»).",
      code: `# http://hq-srv:9877` }
  ],
  checks: [
    { node: "HQ-CLI", note: "В консоли оба задания — «Успешно», архивы появились в /backup.",
      code: `ls -l /backup` }
  ]
}
];