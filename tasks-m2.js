// Модуль 2. КИМ 09.02.06-1-2027, Том 1 (ALT Linux, стенд с BR-FW).
// {{KEY}} и {{KEY.ip|net|mask|pfx|rev}} подставляются из панели «Мой вариант».
window.TASKS_M2 = [
 {
  "id": "m2t0",
  "num": "2.0",
  "title": "Что на стенде задания 2 уже преднастроено",
  "nodes": [
   "ISP",
   "HQ-RTR",
   "BR-RTR",
   "BR-FW",
   "HQ-SRV",
   "BR-SRV",
   "HQ-CLI"
  ],
  "desc": "Задание 2 выполняется на ОТДЕЛЬНОМ стенде. По КИМ 2027 там уже настроены: адреса и шлюзы, NAT, ip-туннель, динамическая маршрутизация, учётные записи sshuser/net_admin, порты SSH, DHCP, DNS, развёрнутый и работающий контроллер домена Samba DC на BR-SRV, а у HQ-SRV — два дополнительных накопителя по 1 ГБ. Проверяют это до начала работ: если DC уже живой, разворачивать домен заново нельзя. Типовые ошибки: Потеря времени и состояния — попытка «пересоздать» домен: samba-tool domain provision поверх работающего DC стирает базы (/var/lib/samba), а восстановления на площадке нет. Сначала samba-tool domain info: отвечает — только настраиваешь, молчит — разворачиваешь по варианту Б в пункте 2.1.",
  "blocks": [
   {
    "title": "Живой ли домен",
    "node": "BR-SRV",
    "code": "samba-tool domain info 127.0.0.1\nsystemctl status samba --no-pager | head -6\nsamba-tool user list"
   },
   {
    "title": "Два доп. диска по 1 ГБ",
    "node": "HQ-SRV",
    "code": "lsblk\nfdisk -l 2>/dev/null | grep -E \"^Disk /dev\""
   },
   {
    "title": "Сеть, туннель, маршрутизация",
    "node": "любой узел",
    "code": "ip -c -br a\nip route\nping -c2 {{BR_SRV.ip}}"
   },
   {
    "title": "DHCP и DNS",
    "node": "HQ-CLI",
    "code": "ip -c -br a\ncat /etc/resolv.conf\nhost hq-srv.{{DOMAIN}}"
   },
   {
    "title": "Учётки и SSH",
    "node": "HQ-SRV",
    "code": "id sshuser\nss -tlnp | grep {{SSH_PORT}}"
   }
  ],
  "checks": []
 },
 {
  "id": "m2t1",
  "num": "2.1",
  "title": "Контроллер домена Samba DC: пользователи, политика, ввод HQ-CLI в домен",
  "nodes": [
   "BR-SRV",
   "HQ-CLI"
  ],
  "desc": "Домен au-team.irpo на BR-SRV. Нужны: 5 пользователей hquser№, группа hq, право аутентификации на HQ-CLI и sudo ровно на cat, grep, id. По КИМ 2027 DC уже развёрнут — тогда работаешь вариантом А. На чистой ОС (как в методичке 2026) — вариант Б: пакет task-samba-dc, остановка конфликтующих служб, очистка баз и интерактивное провизионирование. Типовые ошибки: Пользователей создают без --given-name/--surname, а в Таблице 3 и отчёте их ждут с атрибутами. Расхождение времени → Kerberos падает с KRB5RB. И sudo-строка «%hq ALL=(ALL) NOPASSWD: ALL» — прямое нарушение условия задания.",
  "blocks": [
   {
    "title": "Если APT пишет Wrong method (without TLS): исправить mirror",
    "node": "BR-SRV",
    "code": "backup=\"/root/apt-sources-backup-$(date +%Y%m%d-%H%M%S)\"\nmkdir -p \"$backup\"\ncp -a /etc/apt/sources.list /etc/apt/sources.list.d \"$backup\"/\ngrep -rlE 'https?://mirror\\.yandex\\.ru/altlinux' /etc/apt/sources.list /etc/apt/sources.list.d 2>/dev/null |\n  xargs -r sed -i -E 's#https?://mirror\\.yandex\\.ru/altlinux#http://ftp.altlinux.org/pub/distributions/ALTLinux#g'\napt-get clean\napt-get update",
    "note": "Выполняй только при ошибке Wrong method (without TLS) на скачивании RPM. Yandex перенаправляет пакеты на HTTPS CDN, а ALT может не иметь метода apt-https. Здесь меняется только mirror.yandex.ru/altlinux на официальный mirror, который отдаёт RPM напрямую. Ветка p11 и проверки подписей сохраняются. После блока повтори установку task-samba-dc.",
    "manual": true
   },
   {
    "title": "Вариант Б, если DC нет: снять конфликты и очистить базы",
    "node": "BR-SRV",
    "code": "apt-get update && apt-get install -y task-samba-dc &&\nfor service in smb nmb krb5kdc slapd bind; do\n  systemctl disable $service 2>/dev/null; systemctl stop $service 2>/dev/null\ndone &&\nrm -f /etc/samba/smb.conf &&\nrm -rf /var/lib/samba &&\nrm -rf /var/cache/samba &&\nmkdir -p /var/lib/samba/sysvol",
    "note": "Опасный блок только для чистой ОС без работающего DC. Команды связаны через &&: если установка task-samba-dc завершится ошибкой, очистка конфигов и баз Samba не начнётся. Если предыдущий запуск уже дошёл до очистки, не повторяй её.",
    "danger": true
   },
   {
    "title": "Вариант Б: интерактивное развёртывание домена",
    "node": "BR-SRV",
    "code": "samba-tool domain provision\n# на вопросы жми Enter, кроме пароля администратора:\n# Administrator password: {{PASS}}\n# пароль должен быть не короче 7 символов и содержать минимум 3 группы символов",
    "note": "Samba поднимает собственный DNS — в поле «DNS forwarder IP address» укажи {{EXT_DNS}}, чтобы DC разрешал внешние имена. При правильной базовой настройке (FQDN, время, resolv.conf) остальные параметры подставляются сами.",
    "manual": true
   },
   {
    "title": "Вариант Б: krb5, автозапуск и DNS на себя",
    "node": "BR-SRV",
    "code": "cp /var/lib/samba/private/krb5.conf /etc/krb5.conf\nsed -i 's/^nameserver.*/nameserver 127.0.0.1/' /etc/resolv.conf\nsystemctl enable --now samba\nkinit administrator@{{REALM}}\nklist",
    "manual": true
   },
   {
    "title": "Политика паролей: длина 8, блокировка после 5 неудач",
    "node": "BR-SRV",
    "code": "samba-tool domain passwordsettings show\nsamba-tool domain passwordsettings set --min-pwd-length=8\nsamba-tool domain passwordsettings set --lockout-threshold=5\nsamba-tool domain passwordsettings set --account-lockout-duration=30\nsamba-tool domain passwordsettings show | grep -iE \"minimum|lockout|bad\"",
    "note": "Имя параметра блокировки зависит от версии пакета: в новых --lockout-threshold, в старых --max-bad-pw-count. Посмотри `samba-tool domain passwordsettings set --help` и примени то, что есть, иначе команда упадёт с неизвестным параметром."
   },
   {
    "title": "Пользователи hquser1..5 и группа hq",
    "node": "BR-SRV",
    "code": "for i in 1 2 3 4 5; do\n  samba-tool user create hquser$i {{PASS}} --given-name=\"HQ User $i\" --surname=\"User$i\"\ndone\nsamba-tool group add hq\nfor i in 1 2 3 4 5; do samba-tool group addmembers hq hquser$i; done\nsamba-tool group listmembers hq"
   },
   {
    "title": "DNS на контроллер и проверка SRV-записей",
    "node": "HQ-CLI",
    "code": "sed -i 's/^nameserver.*/nameserver {{BR_SRV.ip}}/' /etc/resolv.conf\nhost -t SRV _ldap._tcp.{{DOMAIN}} {{BR_SRV.ip}}"
   },
   {
    "title": "Ввод в домен",
    "node": "HQ-CLI",
    "code": "apt-get install -y sssd sssd-ad adcli realmd samba-common-tools bind-utils\nrealm join --user=Administrator {{DOMAIN}}\nsystemctl enable --now sssd\nid hquser1"
   },
   {
    "title": "sudo только на cat, grep, id",
    "node": "HQ-CLI",
    "code": "cat > /etc/sudoers.d/hq <<'EOF'\n%hq ALL=(ALL) NOPASSWD:/usr/bin/cat,/usr/bin/grep,/usr/bin/id\nEOF\nvisudo -cf /etc/sudoers.d/hq"
   },
   {
    "title": "Разрешить вход доменной группе (если su не проходит)",
    "node": "HQ-CLI",
    "code": "getent passwd hquser1\nnet rpc rights grant -U Administrator \"{{NETBIOS}}\\\\hq\" SeInteractiveLogonRight -I {{BR_SRV.ip}}\nauthselect select sssd with-mkhomedir --force || true",
    "note": "Права на интерактивный вход в Samba AD по умолчанию есть у Domain Users — если вход не идёт, причина обычно в sssd (не запущен, кэш, home-каталог) или в том, что DNS клиента всё ещё смотрит на HQ-SRV."
   }
  ],
  "checks": [
   {
    "node": "BR-SRV",
    "note": "Domain: {{DOMAIN}}",
    "code": "samba-tool domain info 127.0.0.1"
   },
   {
    "node": "BR-SRV",
    "note": "hquser1..hquser5",
    "code": "samba-tool group listmembers hq"
   },
   {
    "node": "HQ-CLI",
    "note": "uid и группы, включая hq",
    "code": "id hquser1"
   },
   {
    "node": "HQ-CLI",
    "note": "id выполнилась без пароля",
    "code": "su - hquser1 -c \"sudo -n id\""
   },
   {
    "node": "HQ-CLI",
    "note": "ОТКАЗ — другой команды нет в списке",
    "code": "su - hquser1 -c \"sudo -n useradd zz\""
   }
  ]
 },
 {
  "id": "m2t2",
  "num": "2.2",
  "title": "Файловое хранилище: RAID0 на md0 из двух дисков по 1 ГБ",
  "nodes": [
   "HQ-SRV"
  ],
  "desc": "Два неподключённых и неразмеченных диска по 1 ГБ собираются утилитой mdadm в массив уровня 0 с именем устройства md0; конфигурация массива — в /etc/mdadm.conf, файловая система ext4, автомонтирование в /raid. Уровень 0 — это объём и скорость без отказоустойчивости: выйдет один диск, данные теряются. Типовые ошибки: Форматируют /dev/sdb вместо /dev/md0. Устройства в mdadm.conf записывают без --verbose и теряют ARRAY_LINE — после reboot массив собирается как md127 и /raid не монтируется. Формулировка задания 2027 говорит «создайте раздел, отформатируйте раздел» — если эксперт настаивает, поверх md0 делают раздел (fdisk/nvd) и форматируют /dev/md0p1.",
  "blocks": [
   {
    "title": "Посмотреть диски: должны быть 1 ГБ, не смонтированы, не размечены",
    "node": "HQ-SRV",
    "code": "lsblk\nblkid"
   },
   {
    "title": "Собрать массив",
    "node": "HQ-SRV",
    "code": "apt-get install -y mdadm\nmdadm --create --verbose /dev/md0 -l 0 -n 2 /dev/sdb /dev/sdc\nmdadm --detail --scan --verbose | tee -a /etc/mdadm.conf",
    "note": "-l 0 — уровень, -n 2 — число дисков. Имена /dev/sdb /dev/sdc берутся из lsblk: на virtio-дисках это будут /dev/vdb и /dev/vdc — подставь свои."
   },
   {
    "title": "Файловая система и автомонтирование",
    "node": "HQ-SRV",
    "code": "mkfs.ext4 /dev/md0\nmkdir -p /raid\ncp -a /etc/fstab /etc/fstab.bak\nsed -i '\\#[[:space:]]/raid[[:space:]]#d' /etc/fstab\necho '/dev/md0 /raid ext4 defaults 0 0' >> /etc/fstab"
   },
   {
    "title": "Применить монтирование",
    "node": "HQ-SRV",
    "code": "mount -av\ndf -h /raid"
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "md0 : active raid0 sdb[0] sdc[1]",
    "code": "cat /proc/mdstat"
   },
   {
    "node": "HQ-SRV",
    "note": "у md0 тип ext4",
    "code": "lsblk; blkid | grep md0"
   },
   {
    "node": "HQ-SRV",
    "note": "смонтировано, объём ≈ 2 ГБ",
    "code": "df -h /raid"
   }
  ]
 },
 {
  "id": "m2t3",
  "num": "2.3",
  "title": "NFS на HQ-SRV и монтирование на HQ-CLI",
  "nodes": [
   "HQ-SRV",
   "HQ-CLI"
  ],
  "desc": "Общий ресурс /raid/nfs с rw ИСКЛЮЧИТЕЛЬНО для сети в сторону HQ-CLI. На клиенте требуется автомонтирование в /mnt/nfs: формально это autofs, но методичка показывает и простой путь через fstab с _netdev — ниже оба, выбери тот, что примет эксперт на твоей площадке. Типовые ошибки: Экспорт для сети 192.168.200.0/24 «как в примере» вместо своей /28 — доступ получают чужие адреса, и это нарушение условия. На клиенте монтируют без _netdev — при недоступном сервере загрузка висит. И nfs-server не стартовал из-за занятого portmapper, если до этого стоял samba-internal DNS на 111.",
  "blocks": [
   {
    "title": "Пакеты и ресурс",
    "node": "HQ-SRV",
    "code": "apt-get install -y nfs-server nfs-utils\nmkdir /raid/nfs\nchmod 777 /raid/nfs\ncat > /etc/exports <<'EOF'\n/raid/nfs  {{HQ_RTR_V200.net}}/{{HQ_RTR_V200.pfx}}(rw,sync,no_subtree_check,no_root_squash)\nEOF"
   },
   {
    "title": "Запуск сервера",
    "node": "HQ-SRV",
    "code": "exportfs -arv\nsystemctl enable --now nfs-server\nshowmount -e localhost"
   },
   {
    "title": "Пакеты на клиенте",
    "node": "HQ-CLI",
    "code": "apt-get install -y nfs-utils nfs-clients\nmkdir /mnt/nfs\nchmod -R 777 /mnt/nfs"
   },
   {
    "title": "Вариант А — автомонтирование через autofs (формулировка «автомонтирование»)",
    "node": "HQ-CLI",
    "code": "apt-get install -y autofs\ncat > /etc/auto.master.d/nfs.autofs <<'EOF'\n/-  /etc/auto.nfs  --timeout=60\nEOF"
   },
   {
    "title": "Вариант А — карта",
    "node": "HQ-CLI",
    "code": "cat > /etc/auto.nfs <<'EOF'\n/mnt/nfs   -fstype=nfs4,rw   {{HQ_SRV.ip}}:/raid/nfs\nEOF"
   },
   {
    "title": "Вариант А — запуск",
    "node": "HQ-CLI",
    "code": "systemctl enable --now autofs\nls /mnt/nfs\ndf -h | grep nfs"
   },
   {
    "title": "Вариант Б — как в методичке: строка в fstab",
    "node": "HQ-CLI",
    "code": "cp -a /etc/fstab /etc/fstab.bak\nsed -i '\\#[[:space:]]/mnt/nfs[[:space:]]#d' /etc/fstab\necho '{{HQ_SRV.ip}}:/raid/nfs /mnt/nfs nfs defaults,_netdev 0 0' >> /etc/fstab"
   },
   {
    "title": "Вариант Б — применить",
    "node": "HQ-CLI",
    "code": "mount -av\ndf -h | grep nfs"
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "/raid/nfs с {{HQ_RTR_V200.net}}/{{HQ_RTR_V200.pfx}} и rw",
    "code": "exportfs -v"
   },
   {
    "node": "HQ-CLI",
    "note": "файл создан",
    "code": "touch /mnt/nfs/proba"
   },
   {
    "node": "HQ-SRV",
    "note": "proba виден на сервере",
    "code": "ls /raid/nfs"
   }
  ]
 },
 {
  "id": "m2t4",
  "num": "2.4",
  "title": "Служба времени chrony: ISP сервером, четыре клиента",
  "nodes": [
   "ISP",
   "HQ-SRV",
   "HQ-CLI",
   "BR-RTR",
   "BR-SRV"
  ],
  "desc": "Сервер времени — ISP: вышестоящий NTP на выбор участника, стратум сервера 5. Клиенты ровно четыре: HQ-SRV, HQ-CLI, BR-RTR, BR-SRV. HQ-RTR и BR-FW в списке нет — настраивать их не нужно. Типовые ошибки: Без `local stratum 5` ISP без внешнего NTP клиентам не отвечает. systemd-timesyncd не отключён — два демона делят порт. И на EcoRouter клиентах команда другая (`ntp server <шлюз>` в conf t + write memory) — здесь ведём Linux.",
  "blocks": [
   {
    "title": "Конфиг сервера",
    "node": "ISP",
    "code": "apt-get install -y chrony\ncat > /etc/chrony.conf <<'EOF'\npool {{NTP_POOL}} iburst\nlocal stratum 5\nallow all\nEOF"
   },
   {
    "title": "Перезапуск и разрешение NTP",
    "node": "ISP",
    "code": "systemctl restart chronyd\nsystemctl enable chronyd\niptables -A INPUT -p udp --dport 123 -j ACCEPT\nservice iptables save"
   },
   {
    "title": "Клиент: источник — интерфейс ISP со стороны HQ",
    "node": "HQ-SRV",
    "code": "apt-get install -y chrony\necho \"server {{ISP_HQ.ip}} iburst\" >> /etc/chrony.conf\nsystemctl restart chronyd\nsystemctl enable chronyd"
   },
   {
    "title": "Клиент",
    "node": "HQ-CLI",
    "code": "apt-get install -y chrony\necho \"server {{ISP_HQ.ip}} iburst\" >> /etc/chrony.conf\nsystemctl restart chronyd"
   },
   {
    "title": "Клиент: интерфейс ISP со стороны BR",
    "node": "BR-RTR",
    "code": "apt-get install -y chrony\necho \"server {{ISP_BR.ip}} iburst\" >> /etc/chrony.conf\nsystemctl restart chronyd"
   },
   {
    "title": "Клиент: путь к ISP через экран",
    "node": "BR-SRV",
    "code": "apt-get install -y chrony\necho \"server {{ISP_BR.ip}} iburst\" >> /etc/chrony.conf\nsystemctl restart chronyd",
    "note": "BR-SRV идёт к ISP через BR-FW и BR-RTR. Если источник не появляется, а маршрутизация есть — смотри, не отсекает ли BR-FW UDP 123, и есть ли на ISP allow для сети BR."
   }
  ],
  "checks": [
   {
    "node": "ISP",
    "note": "Stratum: 5 (или меньше, если внешний источник живой)",
    "code": "chronyc tracking"
   },
   {
    "node": "HQ-SRV",
    "note": "у источника знак *",
    "code": "chronyc sources -v"
   },
   {
    "node": "BR-SRV",
    "note": "синхронизация есть и из-за экрана",
    "code": "chronyc sources -v"
   },
   {
    "node": "любой узел",
    "note": "одинаковое время",
    "code": "date"
   }
  ]
 },
 {
  "id": "m2t5",
  "num": "2.5",
  "title": "Ansible на BR-SRV: инвентарь из четырёх машин и pong",
  "nodes": [
   "BR-SRV"
  ],
  "desc": "Файл инвентаря должен включать HQ-SRV, HQ-CLI, HQ-RTR и BR-RTR; рабочий каталог — /etc/ansible; все машины отвечают pong без предупреждений и ошибок. «Без предупреждений» означает выключенную проверку ключа и заранее разосланный ключ либо sshpass. Типовые ошибки: BR-SRV в инвентарь не входит — по заданию только четыре перечисленные машины. Жёлтое предупреждение про unknown host = не отключён host_key_checking. И на HQ-CLI sshuser без sudo — ping проходит, а facts потом падают.",
  "blocks": [
   {
    "title": "Пакеты",
    "node": "BR-SRV",
    "code": "apt-get update && apt-get install -y ansible sshpass\nmkdir -p /etc/ansible/PC-INFO\nansible --version | head -3"
   },
   {
    "title": "ansible.cfg",
    "node": "BR-SRV",
    "code": "cat > /etc/ansible/ansible.cfg <<'EOF'\n[defaults]\ninventory      = /etc/ansible/hosts\nhost_key_checking = False\nremote_user    = sshuser\nprivate_key_file = /root/.ssh/id_rsa\nEOF"
   },
   {
    "title": "Инвентарь: четыре узла",
    "node": "BR-SRV",
    "code": "cat > /etc/ansible/hosts <<'EOF'\n[all]\nhq-srv.{{DOMAIN}}  ansible_user=sshuser   ansible_port={{SSH_PORT}}\nhq-cli.{{DOMAIN}}  ansible_user=sshuser   ansible_port={{SSH_PORT}}\nhq-rtr.{{DOMAIN}}  ansible_user=net_admin ansible_port=22\nbr-rtr.{{DOMAIN}}  ansible_user=net_admin ansible_port=22\nEOF"
   },
   {
    "title": "Ключ и рассылка",
    "node": "BR-SRV",
    "code": "ssh-keygen -t rsa -b 4096 -N \"\" -f /root/.ssh/id_rsa\nssh-copy-id -p {{SSH_PORT}} sshuser@{{HQ_SRV.ip}}\nssh-copy-id -p {{SSH_PORT}} sshuser@{{HQ_CLI.ip}}\nssh-copy-id net_admin@{{HQ_RTR_WAN.ip}}\nssh-copy-id net_admin@{{BR_RTR_WAN.ip}}",
    "note": "Вместо ключей методичка допускает sshpass: в инвентаре добавить ansible_password={{PASS}}. Это быстрее, но пароль светится в hosts — эксперт может обратить внимание. Если роутеры будут на EcoRouter, нужны ещё: ansible-galaxy collection install ansible.netcommon cisco.ios, apt-get install -y python3-module-pip, pip3 install ansible-pylibssh и `(config)# security none` на самом роутере."
   },
   {
    "title": "Проверка",
    "node": "BR-SRV",
    "code": "cd /etc/ansible\nansible all -m ping"
   }
  ],
  "checks": [
   {
    "node": "BR-SRV",
    "note": "4",
    "code": "ansible all -m ping | grep -c pong"
   },
   {
    "node": "BR-SRV",
    "note": "имена четырёх машин, без yellow WARNING",
    "code": "ansible all -m command -a \"hostname -f\" -o"
   }
  ]
 },
 {
  "id": "m2t6",
  "num": "2.6",
  "title": "Веб-приложение testapp в Docker на BR-SRV",
  "nodes": [
   "BR-SRV"
  ],
  "desc": "Стек из двух контейнеров — приложение и база. В ALT ставят docker-engine и docker-compose-v2 (не docker-ce), ISO монтируют в /mnt, образы импортируют из /mnt/docker, параметры берут из readme.txt рядом с ними. Требование: приложение доступно снаружи на 8080 и поднимается само после перезапуска узла или контейнеров. Типовые ошибки: docker-ce/docker-compose из чужих репозиториев в ALT не ставятся — нужен docker-engine + docker-compose-v2. Публикация на 127.0.0.1:8080 вместо 0.0.0.0 — снаружи порт не отвечает. Нет restart: always — требование «работоспособно после перезапуска узла» не выполнено.",
  "blocks": [
   {
    "title": "Пакеты и служба",
    "node": "BR-SRV",
    "code": "apt-get install -y docker-engine docker-compose-v2\nsystemctl enable --now docker.service\ndocker version | head -8"
   },
   {
    "title": "Смонтировать Additional.iso и импортировать образы",
    "node": "BR-SRV",
    "code": "mount /dev/sr0 /mnt/\nls /mnt/docker/\ncat /mnt/docker/readme.txt\ndocker load < /mnt/docker/site_latest.tar\ndocker load < /mnt/docker/mariadb_latest.tar\ndocker images"
   },
   {
    "title": "compose.yaml с параметрами из readme.txt",
    "node": "BR-SRV",
    "code": "mkdir -p /opt/docker && cd /opt/docker\ncp /mnt/docker/compose.yaml . 2>/dev/null || vim compose.yaml\ncat > /opt/docker/compose.yaml <<'EOF'\nservices:\n  tespapp:\n    image: site_latest\n    container_name: tespapp\n    restart: always\n    ports:\n      - \"8080:8080\"\n    environment:\n      DB_HOST: db\n      DB_PORT: \"3306\"\n      DB_NAME: appdb_maria\n      DB_USER: webapp\n      DB_PASSWORD: {{PASS}}\n    depends_on:\n      - db\n  db:\n    image: mariadb_latest\n    container_name: db\n    restart: always\n    environment:\n      MYSQL_ROOT_PASSWORD: {{PASS}}\n      MYSQL_DATABASE: appdb_maria\n      MYSQL_USER: webapp\n      MYSQL_PASSWORD: {{PASS}}\nEOF",
    "note": "Имена контейнеров и переменные — как в readme.txt и в формулировке: БД mariadb, пользователь и пароль из перечня переменных, имя БД appdb_maria, порт приложения 8080. В методичке основной контейнер называется tespapp (такая опечатка в КИМе) — оставь ровно так, как требует предоставленный compose.yaml/readme, не «исправляй»."
   },
   {
    "title": "Запуск стека",
    "node": "BR-SRV",
    "code": "cd /opt/docker\ndocker compose up -d\ndocker compose ps"
   }
  ],
  "checks": [
   {
    "node": "BR-SRV",
    "note": "оба контейнера Up, restart always",
    "code": "docker compose ps"
   },
   {
    "node": "BR-SRV",
    "note": "HTTP 200",
    "code": "curl -sI http://localhost:8080 | head -3"
   },
   {
    "node": "BR-SRV",
    "note": "после перезагрузки приложение снова отвечает на 8080 — это отдельный критерий",
    "code": "reboot"
   },
   {
    "node": "HQ-CLI",
    "note": "доступ с других узлов",
    "code": "curl -sI http://{{BR_SRV.ip}}:8080 | head -3"
   }
  ]
 },
 {
  "id": "m2t7",
  "num": "2.7",
  "title": "Веб-приложение на HQ-SRV: Apache + MariaDB + дамп webdb",
  "nodes": [
   "HQ-SRV"
  ],
  "desc": "В ALT весь стек одной кнопкой — пакет lamp-server (Apache + PHP + MariaDB). Служба веб-сервера в ALT называется httpd2, а не httpd, и клиент базы — mariadb, а не mysql. Дамп иногда приходит в UTF-16 — тогда его сначала конвертят iconv. Типовые ошибки: Команда mysql и служба httpd в ALT не находятся — это ошибка «не работает» по умолчанию: нужен mariadb и httpd2. Дамп импортируют в базу с другим именем или под root без пользователя web — приложение не подключается. И копруют только index.php, забывая директорию images: картинки тогда 404.",
  "blocks": [
   {
    "title": "Установить стек",
    "node": "HQ-SRV",
    "code": "apt-get install -y lamp-server\nsystemctl enable --now mariadb\nsystemctl enable --now httpd2"
   },
   {
    "title": "Файлы приложения в каталог веб-сервера",
    "node": "HQ-SRV",
    "code": "mount /dev/sr0 /mnt/\nls /mnt/web/\ncp /mnt/web/index.php /var/www/html/\ncp /mnt/web/logo.png /var/www/html/ 2>/dev/null\ncp -r /mnt/web/images /var/www/html/ 2>/dev/null\nls -l /var/www/html/"
   },
   {
    "title": "База webdb и пользователь web",
    "node": "HQ-SRV",
    "code": "mariadb -u root << 'SQLEOF'\nCREATE DATABASE webdb;\nCREATE USER 'web'@'localhost' IDENTIFIED BY '{{PASS}}';\nGRANT ALL PRIVILEGES ON webdb.* TO 'web'@'localhost' WITH GRANT OPTION;\nFLUSH PRIVILEGES;\nEXIT\nSQLEOF"
   },
   {
    "title": "Импорт дампа",
    "node": "HQ-SRV",
    "code": "cd /root\ncp /mnt/web/dump.sql ./\nmariadb -u web -p{{PASS}} -D webdb < dump.sql\nmariadb -u web -p{{PASS}} -D webdb -e \"SHOW TABLES;\"",
    "note": "Если dump.sql в кодировке UTF-16 (проверяется командой file dump.sql), импорт упадёт. Тогда: iconv -f UTF-16LE -t UTF-8 dump.sql -o dump_new.sql и импортировать dump_new.sql той же командой."
   },
   {
    "title": "Учётные данные подключения в index.php",
    "node": "HQ-SRV",
    "code": "grep -n -iE \"host|user|pass|db|database\" /var/www/html/index.php | head -20\nvim /var/www/html/index.php\nsystemctl restart httpd2"
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "страница приложения, без ошибки подключения к БД",
    "code": "curl -s http://localhost/ | head -20"
   },
   {
    "node": "HQ-SRV",
    "note": "200, image/png",
    "code": "curl -sI http://localhost/logo.png | head -3"
   },
   {
    "node": "HQ-SRV",
    "note": "данные из дампа на месте",
    "code": "mariadb -u web -p{{PASS}} -D webdb -e \"SELECT COUNT(*) FROM <таблица>;\""
   }
  ]
 },
 {
  "id": "m2t8",
  "num": "2.8",
  "title": "Статическая трансляция портов на HQ-RTR и BR-RTR",
  "nodes": [
   "HQ-RTR",
   "BR-RTR"
  ],
  "desc": "Четыре проброса: 8080 → веб-приложение на HQ-SRV (на HQ-RTR), 8080 → testapp на BR-SRV (на BR-RTR), и порт {{SSH_PORT}} → {{SSH_PORT}} на оба сервера для внешнего SSH. На Linux это DNAT в цепочке PREROUTING плюс разрешение в FORWARD. Типовые ошибки: Только DNAT без FORWARD — соединение висит. Проброс на -o вместо -i. Не сделали service iptables save — после перезагрузки пробросов нет, а проверка «доступно извне» как раз после ребута и делается.",
  "blocks": [
   {
    "title": "8080 → HQ-SRV:80 и {{SSH_PORT}} → HQ-SRV",
    "node": "HQ-RTR",
    "code": "iptables -t nat -A PREROUTING -i {{IF_HQRTR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{HQ_SRV.ip}}:80\niptables -A FORWARD -d {{HQ_SRV.ip}} -p tcp --dport 80 -j ACCEPT\niptables -t nat -A PREROUTING -i {{IF_HQRTR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{HQ_SRV.ip}}:{{SSH_PORT}}\niptables -A FORWARD -d {{HQ_SRV.ip}} -p tcp --dport {{SSH_PORT}} -j ACCEPT\nservice iptables save",
    "note": "Веб-приложение на HQ-SRV слушает 80, снаружи его просят на 8080 — отсюда разные порты в DNAT (в методе EcoRouter это одна строка: ip nat source static tcp {{HQ_SRV.ip}} 80 {{HQ_RTR_WAN.ip}} 8080). Если приложение поднято на 8080 — ставь :8080."
   },
   {
    "title": "8080 → BR-SRV и {{SSH_PORT}} → BR-SRV",
    "node": "BR-RTR",
    "code": "iptables -t nat -A PREROUTING -i {{IF_BRRTR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{BR_SRV.ip}}:8080\niptables -A FORWARD -d {{BR_SRV.ip}} -p tcp --dport 8080 -j ACCEPT\niptables -t nat -A PREROUTING -i {{IF_BRRTR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{BR_SRV.ip}}:{{SSH_PORT}}\niptables -A FORWARD -d {{BR_SRV.ip}} -p tcp --dport {{SSH_PORT}} -j ACCEPT\nservice iptables save",
    "note": "Путь к BR-SRV идёт через BR-FW: на экране должно быть разрешено пересылание на {{BR_SRV.ip}}, иначе DNAT отработает, а пакет не дойдёт."
   }
  ],
  "checks": [
   {
    "node": "HQ-RTR",
    "note": "два правила DNAT",
    "code": "iptables -t nat -L PREROUTING -n -v"
   },
   {
    "node": "ISP",
    "note": "ответ от приложения HQ-SRV",
    "code": "curl -sI http://{{HQ_RTR_WAN.ip}}:8080 | head -3"
   },
   {
    "node": "ISP",
    "note": "ответ от testapp",
    "code": "curl -sI http://{{BR_RTR_WAN.ip}}:8080 | head -3"
   },
   {
    "node": "ISP",
    "note": "SSH через проброс",
    "code": "ssh -p {{SSH_PORT}} sshuser@{{HQ_RTR_WAN.ip}}"
   }
  ]
 },
 {
  "id": "m2t9",
  "num": "2.9",
  "title": "Яндекс Браузер на HQ-CLI",
  "nodes": [
   "HQ-CLI"
  ],
  "desc": "Отдельный проверяемый пункт: установить удобным способом и отметить в отчёте. Нужен для дальнейших проверок сайта и сертификатов. Типовые ошибки: rpm -ivh без зависимостей ставится, но не запускается — apt-get install ./файл.rpm решает зависимости сам. Скриншот для отчёта делают именно с rpm -qa, если на ВМ нет графики.",
  "blocks": [
   {
    "title": "Установка из репозитория",
    "node": "HQ-CLI",
    "code": "apt-get install -y yandex-browser-stable\nrpm -q yandex-browser-stable"
   },
   {
    "title": "Если пакета нет — через Центр приложений или rpm",
    "node": "HQ-CLI",
    "code": "cd /tmp\ncurl -LO \"https://repo.yandex.ru/yandex-browser/rpm/stable/x86_64/yandex-browser-current.stable.x86_64.rpm\"\napt-get install -y ./yandex-browser-current.stable.x86_64.rpm || rpm -ivh yandex-browser-current.stable.x86_64.rpm",
    "note": "Второй «удобный способ» из методички — Центр приложений (графически). На экзамене быстрее apt, но если репозиторий недоступен, Центр приложений с заранее скачанным пакетом спасает."
   }
  ],
  "checks": [
   {
    "node": "HQ-CLI",
    "note": "имя и версия",
    "code": "rpm -q yandex-browser-stable"
   },
   {
    "node": "HQ-CLI",
    "note": "пакет в списке — это и есть запись в отчёт",
    "code": "rpm -qa | grep yandex"
   }
  ]
 }
];
