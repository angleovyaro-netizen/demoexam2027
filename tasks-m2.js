// Модуль 2. Организация сетевого администрирования (КОД 09.02.06-1-2026)
// {{VAR}} подставляются из панели «Мой вариант».
window.TASKS_M2 = [
{
  id: "m2t1", num: "2.1", title: "Контроллер домена Samba DC + пользователи и группа hq",
  nodes: ["BR-SRV"],
  desc: "Домен au-team.irpo на BR-SRV, 5 пользователей hquser1–5, группа hq. Стенд модуля 2 преднастроен: сеть, NAT, туннель, маршрутизация, sshuser/net_admin, SSH-порт, DHCP и DNS уже работают.",
  blocks: [
    { title: "Установка и очистка старой конфигурации", node: "BR-SRV", danger: true,
      note: "ОПАСНО: rm -rf удаляет базы Samba — если домен уже развёрнут, он будет уничтожен. Делай только на чистом стенде или после снапшота.",
      code:
`apt-get update && apt-get install -y task-samba-dc
for s in smb nmb krb5kdc slapd bind; do systemctl disable --now $s || true; done
rm -f /etc/samba/smb.conf
rm -rf /var/lib/samba /var/cache/samba
mkdir -p /var/lib/samba/sysvol` },
    { title: "Развёртывание домена (неинтерактивно)", node: "BR-SRV",
      note: "Пароль администратора должен содержать символы 3 групп из 4 (буквы верх/низ, цифры, спецсимволы) — P@ssw0rd подходит. Интерактивный вариант: samba-tool domain provision (на вопросы Enter, кроме пароля).",
      code:
`samba-tool domain provision --realm={{REALM}} --domain={{NETBIOS}} --server-role=dc --dns-backend=SAMBA_INTERNAL --adminpass='{{PASS}}' --option="dns forwarder={{DNS_FWD}}"` },
    { title: "Kerberos, DNS на себя, запуск службы", node: "BR-SRV",
      note: "На ALT /etc/resolv.conf перезаписывается etcnet — поэтому дублируем в /etc/net/ifaces/<интерфейс>/resolv.conf. Интерфейс смотри: ip -c a.",
      code:
`cp /var/lib/samba/private/krb5.conf /etc/krb5.conf
echo "nameserver 127.0.0.1" > /etc/resolv.conf
echo "nameserver 127.0.0.1" > /etc/net/ifaces/{{SRV_IF}}/resolv.conf
systemctl enable --now samba` },
    { title: "Группа hq и 5 пользователей циклом", node: "BR-SRV",
      code:
`samba-tool group add hq
for i in 1 2 3 4 5; do
  samba-tool user create hquser$i '{{PASS}}'
  samba-tool user setexpiry hquser$i --noexpiry
  samba-tool group addmembers hq hquser$i
done` }
  ],
  checks: [
    { node: "BR-SRV", note: "kinit спросит пароль администратора домена ({{PASS}}). Имя домена в kinit — ЗАГЛАВНЫМИ.",
      code:
`samba-tool domain level show
samba-tool user list
samba-tool group listmembers hq
kinit administrator@{{REALM}}
klist
host {{DOMAIN}} 127.0.0.1
host -t SRV _ldap._tcp.{{DOMAIN}} 127.0.0.1` }
  ]
},
{
  id: "m2t2", num: "2.2", title: "Ввод HQ-CLI в домен + ограниченный sudo для группы hq",
  nodes: ["HQ-CLI"],
  desc: "DNS клиента — контроллер домена BR-SRV. Ввод через SSSD. Пользователи hq могут sudo только cat, grep, id.",
  blocks: [
    { title: "DNS на контроллер домена", node: "HQ-CLI",
      code:
`echo "nameserver {{BR_SRV}}" > /etc/resolv.conf
echo "nameserver {{BR_SRV}}" > /etc/net/ifaces/{{CLI_IF}}/resolv.conf
host {{DOMAIN}}` },
    { title: "Ввод в домен (SSSD)", node: "HQ-CLI",
      note: "Альтернатива через GUI: ЦУС → Пользователи → Аутентификация → Домен Active Directory → SSSD → Применить → administrator / {{PASS}}. После ввода — перезагрузка.",
      code:
`apt-get update && apt-get install -y task-auth-ad-sssd
system-auth write ad {{DOMAIN}} hq-cli.{{DOMAIN}} {{NETBIOS}} administrator '{{PASS}}'` },
    { title: "Роли и ограниченный sudo", node: "HQ-CLI",
      note: "Проверь, что строка %wheel в /etc/sudoers закомментирована — иначе группа hq (через wheel) получит полный sudo. После — reboot.",
      code:
`apt-get install -y libnss-role
control libnss-role enabled
roleadd hq wheel
echo '%hq ALL=(ALL) /bin/cat, /bin/grep, /usr/bin/id' > /etc/sudoers.d/hq
chmod 440 /etc/sudoers.d/hq
reboot` }
  ],
  checks: [
    { node: "HQ-CLI", note: "Войди в сеанс доменным пользователем hquser1. sudo cat — работает, sudo ls — отказ.",
      code:
`id hquser1
sudo -l -U hquser1
# из сеанса hquser1:
sudo cat /etc/hostname
sudo ls /root` }
  ]
},
{
  id: "m2t3", num: "2.3", title: "RAID0 из двух дисков 1 ГБ → /raid",
  nodes: ["HQ-SRV"],
  desc: "md0, ext4, автомонтирование в /raid. Диски уже подключены к ВМ (преднастройка стенда).",
  blocks: [
    { title: "Создание массива и ФС", node: "HQ-SRV",
      note: "Сначала lsblk: два неразмеченных диска по 1 ГБ (обычно sdb и sdc, на virtio — vdb/vdc). Подставь свои имена.",
      code:
`lsblk
apt-get install -y mdadm
mdadm --create /dev/md0 --level=0 --raid-devices=2 /dev/sdb /dev/sdc
mdadm --detail --scan | tee -a /etc/mdadm.conf
mkfs.ext4 /dev/md0
mkdir -p /raid
echo '/dev/md0 /raid ext4 defaults 0 0' >> /etc/fstab
mount -av` }
  ],
  checks: [
    { node: "HQ-SRV", code:
`lsblk
cat /proc/mdstat
df -h /raid` }
  ]
},
{
  id: "m2t4", num: "2.4", title: "NFS: /raid/nfs только для сети HQ-CLI",
  nodes: ["HQ-SRV", "HQ-CLI"],
  desc: "Сервер NFS на HQ-SRV, rw только для сети VLAN 200. Клиент HQ-CLI автомонтирует в /mnt/nfs.",
  blocks: [
    { title: "Сервер NFS", node: "HQ-SRV",
      code:
`apt-get install -y nfs-server nfs-utils
mkdir -p /raid/nfs
chmod 777 /raid/nfs
echo '/raid/nfs {{CLI_NET}}(rw,no_root_squash,no_subtree_check)' >> /etc/exports
systemctl enable --now nfs-server
exportfs -rav` },
    { title: "Клиент: автомонтирование", node: "HQ-CLI",
      code:
`apt-get install -y nfs-utils nfs-clients
mkdir -p /mnt/nfs
echo '{{HQ_SRV}}:/raid/nfs /mnt/nfs nfs defaults,_netdev 0 0' >> /etc/fstab
mount -av` }
  ],
  checks: [
    { node: "HQ-CLI", code:
`showmount -e {{HQ_SRV}}
touch /mnt/nfs/test.txt
ls -l /mnt/nfs` },
    { node: "HQ-SRV", note: "Файл test.txt должен появиться здесь:", code: `ls -l /raid/nfs` }
  ]
},
{
  id: "m2t5", num: "2.5", title: "chrony: ISP — сервер stratum 5, остальные — клиенты",
  nodes: ["ISP", "HQ-SRV", "HQ-CLI", "BR-RTR", "BR-SRV"],
  desc: "Вышестоящий NTP — на выбор. Клиенты: HQ-SRV, HQ-CLI, BR-RTR, BR-SRV (HQ-RTR клиентом НЕ является).",
  blocks: [
    { title: "Сервер времени", node: "ISP",
      code:
`cat > /etc/chrony.conf <<'EOF'
server {{NTP_UP}} iburst
driftfile /var/lib/chrony/drift
makestep 1.0 3
rtcsync
local stratum 5
allow 192.168.0.0/16
allow 172.16.0.0/16
allow 10.0.0.0/8
EOF
systemctl restart chronyd` },
    { title: "Клиенты офиса HQ", node: "HQ-SRV и HQ-CLI",
      note: "Выполни на каждой из двух машин. Адрес ISP — со стороны HQ.",
      code:
`sed -i -E 's/^(pool|server)/#&/' /etc/chrony.conf
echo 'server {{ISP_HQ}} iburst' >> /etc/chrony.conf
systemctl restart chronyd` },
    { title: "Клиенты офиса BR", node: "BR-RTR и BR-SRV",
      note: "Выполни на каждой из двух машин. Адрес ISP — со стороны BR. BR-RTR на ALT — те же команды; на EcoRouter было бы: conf t → ntp server {{ISP_BR}} → write memory.",
      code:
`sed -i -E 's/^(pool|server)/#&/' /etc/chrony.conf
echo 'server {{ISP_BR}} iburst' >> /etc/chrony.conf
systemctl restart chronyd` }
  ],
  checks: [
    { node: "все клиенты", note: "У ISP stratum 5, у клиентов 6. Звёздочка * у источника = синхронизация.",
      code:
`chronyc sources -v
chronyc tracking` }
  ]
},
{
  id: "m2t6", num: "2.6", title: "Ansible на BR-SRV: инвентарь и pong без ошибок",
  nodes: ["BR-SRV"],
  desc: "Инвентарь: HQ-SRV, HQ-CLI, HQ-RTR, BR-RTR. Рабочий каталог /etc/ansible. Все роутеры на ALT — подключаемся по SSH (sshuser на серверах, net_admin на роутерах, порт серверов {{SSH_PORT}}).",
  blocks: [
    { title: "Установка", node: "BR-SRV",
      code: `apt-get update && apt-get install -y ansible sshpass` },
    { title: "Инвентарь /etc/ansible/hosts", node: "BR-SRV",
      note: "Пользователь HQ-CLI — локальный пользователь стенда (по умолчанию user). Пароли sudo не нужны: sshuser и net_admin преднастроены с NOPASSWD.",
      code:
`cat > /etc/ansible/hosts <<'EOF'
[servers]
hq-srv ansible_host={{HQ_SRV}} ansible_port={{SSH_PORT}} ansible_user=sshuser
hq-cli ansible_host={{HQ_CLI}} ansible_user={{CLI_USER}}

[routers]
hq-rtr ansible_host={{TUN_HQ}} ansible_user=net_admin
br-rtr ansible_host={{BR_GW}} ansible_user=net_admin

[all:vars]
ansible_password={{PASS}}
ansible_become=yes
ansible_become_password={{PASS}}
ansible_ssh_common_args='-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null'
ansible_python_interpreter=/usr/bin/python3
EOF` },
    { title: "Конфигурация /etc/ansible/ansible.cfg", node: "BR-SRV",
      code:
`cat > /etc/ansible/ansible.cfg <<'EOF'
[defaults]
inventory = /etc/ansible/hosts
host_key_checking = False
interpreter_python = auto_silent
deprecation_warnings = False
EOF` }
  ],
  checks: [
    { node: "BR-SRV", note: "Все 4 машины — зелёный SUCCESS с pong, без предупреждений.",
      code: `cd /etc/ansible && ansible all -m ping` }
  ]
},
{
  id: "m2t7", num: "2.7", title: "Docker: testapp + MariaDB на BR-SRV (порт 8080)",
  nodes: ["BR-SRV"],
  desc: "Образы site_latest и mariadb_latest с Additional.iso. Контейнер приложения по КОД называется tespapp (да, с такой опечаткой), БД — db. СУБД: mariadb, порт 3306, пользователь {{DB_USER}}, пароль {{DB_PASS}}, БД {{DB_NAME}}.",
  blocks: [
    { title: "Docker и импорт образов", node: "BR-SRV",
      note: "Если CD-устройств два, Additional.iso может быть /dev/sr1 — проверь lsblk.",
      code:
`apt-get install -y docker-engine docker-compose-v2
systemctl enable --now docker
mount /dev/sr0 /mnt
docker load < /mnt/docker/site_latest.tar
docker load < /mnt/docker/mariadb_latest.tar
cat /mnt/docker/readme.txt` },
    { title: "compose.yaml", node: "BR-SRV",
      note: "ВАЖНО: имена переменных окружения и внутренний порт приложения сверь с readme.txt на ISO (здесь типовой вариант: приложение слушает 8000). restart: always обеспечивает работу после перезагрузки.",
      code:
`mkdir -p /opt/testapp
cat > /opt/testapp/compose.yaml <<'EOF'
services:
  db:
    image: mariadb_latest
    container_name: db
    restart: always
    environment:
      MARIADB_ROOT_PASSWORD: "{{DB_PASS}}"
      MARIADB_DATABASE: "{{DB_NAME}}"
      MARIADB_USER: "{{DB_USER}}"
      MARIADB_PASSWORD: "{{DB_PASS}}"
    ports:
      - "3306:3306"
  tespapp:
    image: site_latest
    container_name: tespapp
    restart: always
    depends_on:
      - db
    ports:
      - "8080:8000"
    environment:
      DB_TYPE: mariadb
      DB_HOST: db
      DB_PORT: "3306"
      DB_NAME: "{{DB_NAME}}"
      DB_USER: "{{DB_USER}}"
      DB_PASS: "{{DB_PASS}}"
EOF
cd /opt/testapp && docker compose up -d` }
  ],
  checks: [
    { node: "BR-SRV", note: "Оба контейнера Up; страница отвечает. После reboot — тоже.",
      code:
`docker compose ps
curl -I http://localhost:8080
docker ps` }
  ]
},
{
  id: "m2t8", num: "2.8", title: "Веб-приложение Apache + MariaDB на HQ-SRV",
  nodes: ["HQ-SRV"],
  desc: "Файлы и dump.sql — в директории web на Additional.iso. БД webdb, пользователь web с паролем {{PASS}}.",
  blocks: [
    { title: "LAMP и файлы приложения", node: "HQ-SRV",
      code:
`apt-get install -y lamp-server
mount /dev/sr0 /mnt
cp /mnt/web/index.php /var/www/html/
cp -r /mnt/web/images /var/www/html/ 2>/dev/null || cp /mnt/web/logo.png /var/www/html/
systemctl enable --now mariadb` },
    { title: "БД webdb и пользователь web", node: "HQ-SRV",
      code:
`mariadb -u root <<'EOF'
CREATE DATABASE webdb;
CREATE USER '{{WEB_USER}}'@'localhost' IDENTIFIED BY '{{PASS}}';
GRANT ALL PRIVILEGES ON webdb.* TO '{{WEB_USER}}'@'localhost';
FLUSH PRIVILEGES;
EOF` },
    { title: "Импорт дампа", node: "HQ-SRV",
      note: "Если dump.sql в UTF-16 (ошибка синтаксиса при импорте): iconv -f UTF-16LE -t UTF-8 /root/dump.sql -o /root/dump8.sql и импортируй dump8.sql.",
      code:
`cp /mnt/web/dump.sql /root/
mariadb -u {{WEB_USER}} -p'{{PASS}}' -D webdb < /root/dump.sql` },
    { title: "Учётные данные в index.php и запуск", node: "HQ-SRV", manual: true,
      note: "Открой vim /var/www/html/index.php и впиши: сервер localhost, пользователь {{WEB_USER}}, пароль {{PASS}}, база webdb. Затем запусти веб-сервер:",
      code:
`vim /var/www/html/index.php
systemctl enable --now httpd2` }
  ],
  checks: [
    { node: "HQ-SRV", code:
`curl -I http://localhost/index.php
mariadb -u {{WEB_USER}} -p'{{PASS}}' -e "SHOW TABLES" webdb` },
    { node: "HQ-CLI", note: "В браузере: http://{{HQ_SRV}} — страница с данными из БД.", code: `curl -I http://{{HQ_SRV}}/index.php` }
  ]
},
{
  id: "m2t9", num: "2.9", title: "Проброс портов на роутерах (ALT: iptables DNAT)",
  nodes: ["HQ-RTR", "BR-RTR"],
  desc: "8080 → веб-приложения, {{SSH_PORT}} → SSH серверов. На ALT вместо EcoRouter-команд ip nat source static — DNAT в iptables. NAT в интернет уже преднастроен — правила только ДОБАВЛЯЕМ.",
  blocks: [
    { title: "HQ-RTR: 8080→80 и SSH→HQ-SRV", node: "HQ-RTR",
      note: "Если стенд использует nftables вместо iptables: nft add chain ip nat PREROUTING { type nat hook prerouting priority 0 \\; } и nft add rule ip nat PREROUTING ip daddr {{HQ_WAN}} tcp dport 8080 dnat to {{HQ_SRV}}:80 (аналогично 2026), сохранить: nft list ruleset > /etc/nftables/nftables.nft.",
      code:
`iptables -t nat -A PREROUTING -d {{HQ_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{HQ_SRV}}:80
iptables -t nat -A PREROUTING -d {{HQ_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{HQ_SRV}}:{{SSH_PORT}}
iptables -A FORWARD -d {{HQ_SRV}} -p tcp -m multiport --dports 80,{{SSH_PORT}} -j ACCEPT
iptables-save > /etc/sysconfig/iptables
systemctl enable --now iptables` },
    { title: "BR-RTR: 8080→8080 и SSH→BR-SRV", node: "BR-RTR",
      code:
`iptables -t nat -A PREROUTING -d {{BR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{BR_SRV}}:8080
iptables -t nat -A PREROUTING -d {{BR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{BR_SRV}}:{{SSH_PORT}}
iptables -A FORWARD -d {{BR_SRV}} -p tcp -m multiport --dports 8080,{{SSH_PORT}} -j ACCEPT
iptables-save > /etc/sysconfig/iptables
systemctl enable --now iptables` }
  ],
  checks: [
    { node: "ISP", note: "Веб-приложения и SSH должны быть доступны через WAN-адреса роутеров:",
      code:
`curl -I http://{{HQ_WAN}}:8080
curl -I http://{{BR_WAN}}:8080
ssh -p {{SSH_PORT}} sshuser@{{HQ_WAN}}
ssh -p {{SSH_PORT}} sshuser@{{BR_WAN}}` }
  ]
},
{
  id: "m2t10", num: "2.10", title: "nginx reverse proxy на ISP: web.* и docker.*",
  nodes: ["ISP", "HQ-CLI"],
  desc: "web.{{DOMAIN}} → приложение HQ-SRV, docker.{{DOMAIN}} → testapp. Запросы идут через проброшенные порты 8080 на WAN-адресах роутеров.",
  blocks: [
    { title: "Конфигурация прокси", node: "ISP",
      code:
`apt-get install -y nginx
cat > /etc/nginx/sites-available.d/default.conf <<'EOF'
server {
    listen 80;
    server_name web.{{DOMAIN}};
    location / {
        proxy_pass http://{{HQ_WAN}}:8080;
        proxy_set_header Host $host;
    }
}
server {
    listen 80;
    server_name docker.{{DOMAIN}};
    location / {
        proxy_pass http://{{BR_WAN}}:8080;
        proxy_set_header Host $host;
    }
}
EOF
ln -sf /etc/nginx/sites-available.d/default.conf /etc/nginx/sites-enabled.d/default.conf
nginx -t && systemctl enable --now nginx` },
    { title: "Имена на клиента (DNS домена их не знает)", node: "HQ-CLI",
      note: "DNS клиента — Samba DC, записей web/docker там нет. Проще всего — /etc/hosts. Альтернатива: samba-tool dns add на BR-SRV.",
      code:
`echo '{{ISP_HQ}} web.{{DOMAIN}} docker.{{DOMAIN}}' >> /etc/hosts` }
  ],
  checks: [
    { node: "HQ-CLI", code:
`curl -I http://web.{{DOMAIN}}
curl -I http://docker.{{DOMAIN}}` }
  ]
},
{
  id: "m2t11", num: "2.11", title: "Web-аутентификация на ISP: WEB / пароль",
  nodes: ["ISP"],
  desc: "При обращении к web.{{DOMAIN}} — запрос логина/пароля (WEB / {{PASS}}), хранилище /etc/nginx/.htpasswd.",
  blocks: [
    { title: "htpasswd и auth_basic", node: "ISP",
      note: "apache2 ставится только ради утилиты htpasswd — службу apache НЕ запускай (порт 80 занят nginx).",
      code:
`apt-get install -y apache2
htpasswd -bc /etc/nginx/.htpasswd WEB '{{PASS}}'
cat > /etc/nginx/sites-available.d/default.conf <<'EOF'
server {
    listen 80;
    server_name web.{{DOMAIN}};
    location / {
        proxy_pass http://{{HQ_WAN}}:8080;
        proxy_set_header Host $host;
        auth_basic "Authorized access";
        auth_basic_user_file /etc/nginx/.htpasswd;
    }
}
server {
    listen 80;
    server_name docker.{{DOMAIN}};
    location / {
        proxy_pass http://{{BR_WAN}}:8080;
        proxy_set_header Host $host;
    }
}
EOF
nginx -t && systemctl restart nginx` }
  ],
  checks: [
    { node: "HQ-CLI", note: "Без пароля — 401, с паролем — 200. В браузере появится окно входа.",
      code:
`curl -I http://web.{{DOMAIN}}
curl -I -u WEB:'{{PASS}}' http://web.{{DOMAIN}}` }
  ]
},
{
  id: "m2t12", num: "2.12", title: "Яндекс Браузер на HQ-CLI",
  nodes: ["HQ-CLI"],
  desc: "Установку отметь в отчёте (ФамилияУчастникаМодуль2).",
  blocks: [
    { title: "Установка", node: "HQ-CLI",
      code: `apt-get install -y yandex-browser-stable` }
  ],
  checks: [
    { node: "HQ-CLI", code: `yandex-browser-stable --version` }
  ]
}
];