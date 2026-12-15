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
"code": "lsblk\nfdisk -l 2>/dev/null | grep -E "^Disk /dev""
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
"desc": "Домен au-team.irpo на BR-SRV. Нужны: 5 пользователей hquser№, группа hq, право аутентификации на HQ-CLI и sudo ровно на cat, grep, id. По КИМ 2027 DC уже развёрнут — тогда работаешь вариантом А. На чистой ОС (как в методичке 2026) — вариант Б: пакет task-samba-dc, остановка конфликтующих служб, очистка баз и интерактивное провизионирование. Типовые ошибки: Пользователей создают без --given-name/--surname, а в Таблице 3 и отчёте их ждут с атрибутами. Расхождение времени → Kerberos падает с KRB5RB. На HQ-CLI забывают включить короткие имена в sssd (use_fully_qualified_names = False), автосоздание домашних каталогов (pam_mkhomedir.so) и открыть sudo через control sudo public.",
"blocks": [
{
"title": "Если APT пишет Wrong method (without TLS): исправить mirror",
"node": "BR-SRV",
"code": "backup="/root/apt-sources-backup-$(date +%Y%m%d-%H%M%S)"\nmkdir -p "backup\"\ncp -a /etc/apt/sources.list /etc/apt/sources.list.d \"backup"/\ngrep -rlE 'https?://mirror\.yandex\.ru/altlinux' /etc/apt/sources.list /etc/apt/sources.list.d 2>/dev/null | xargs -r sed -i -E 's#https?://mirror\.yandex\.ru/altlinux#altlinux.org clean\napt-get update",
"note": "Выполняй только при ошибке Wrong method (without TLS) на скачивании RPM. Yandex перенаправляет пакеты на HTTPS CDN, а ALT может не иметь метода apt-https. Здесь меняется только mirror.yandex.ru/altlinux на официальный mirror, который отдаёт RPM напрямую.",
"manual": true
},
{
"title": "Вариант Б, если DC нет: снять конфликты и очистить базы",
"node": "BR-SRV",
"code": "apt-get update && apt-get install -y task-samba-dc &&\nfor service in smb nmb krb5kdc slapd bind; do\n  systemctl disable service 2>/dev/null; systemctl stop service 2>/dev/null\ndone &&\nrm -f /etc/samba/smb.conf &&\nrm -rf /var/lib/samba &&\nrm -rf /var/cache/samba &&\nmkdir -p /var/lib/samba/sysvol",
"note": "Опасный блок только для чистой ОС без работающего DC. Перед samba-tool domain provision стандартный /etc/samba/smb.conf должен быть удалён, иначе провизионирование завершится ошибкой.",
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
"code": "cp /var/lib/samba/private/krb5.conf /etc/krb5.conf\nsed -i 's/^nameserver./nameserver 127.0.0.1/' /etc/resolv.conf\nsystemctl enable --now samba\nkinit administrator@{{REALM}}\nklist",
"manual": true
},
{
"title": "Политика паролей: длина 8, блокировка после 5 неудач",
"node": "BR-SRV",
"code": "samba-tool domain passwordsettings show\nsamba-tool domain passwordsettings set --min-pwd-length=8\nsamba-tool domain passwordsettings set --lockout-threshold=5\nsamba-tool domain passwordsettings set --account-lockout-duration=30\nsamba-tool domain passwordsettings show | grep -iE "minimum|lockout|bad"",
"note": "Имя параметра блокировки зависит от версии пакета: в новых --lockout-threshold, в старых --max-bad-pw-count. Посмотри samba-tool domain passwordsettings set --help и примени то, что есть."
},
{
"title": "Пользователи hquser1..5 и группа hq",
"node": "BR-SRV",
"code": "for i in 1 2 3 4 5; do\n  samba-tool user create hquser$i {{PASS}} --given-name="HQ User \(i\"{-}-surname=\"{U}ser\)i"\ndone\nsamba-tool group add hq\nfor i in 1 2 3 4 5; do samba-tool group addmembers hq hquser$i; done\nsamba-tool group listmembers hq"
},
{
"title": "DNS на контроллер и проверка SRV-записей",
"node": "HQ-CLI",
"code": "sed -i 's/^nameserver./nameserver {{BR_SRV.ip}}/' /etc/resolv.conf\nhost -t SRV _ldap._tcp.{{DOMAIN}} {{BR_SRV.ip}}"
},
{
"title": "Ввод в домен, короткие имена и mkhomedir",
"node": "HQ-CLI",
"code": "apt-get install -y sssd sssd-ad adcli realmd samba-common-tools bind-utils pam_mkhomedir\nrealm join --user=Administrator {{DOMAIN}}\nsed -i 's/use_fully_qualified_names = True/use_fully_qualified_names = False/' /etc/sssd/sssd.conf\ngrep -q 'pam_mkhomedir.so' /etc/pam.d/system-auth || echo 'session optional pam_mkhomedir.so skel=/etc/skel umask=0077' >> /etc/pam.d/system-auth\nsystemctl enable --now sssd\nsystemctl restart sssd\nid hquser1",
"note": "Без use_fully_qualified_names = False система требует логин в формате hquser1@{{DOMAIN}}, а без pam_mkhomedir.so при первом входе доменного пользователя не создаётся домашний каталог."
},
{
"title": "sudo только на cat, grep, id и открытие control sudo",
"node": "HQ-CLI",
"code": "control sudo public\ncat > /etc/sudoers.d/hq <<'EOF'\n%hq ALL=(ALL) NOPASSWD:/usr/bin/cat,/usr/bin/grep,/usr/bin/id\nEOF\nchmod 440 /etc/sudoers.d/hq\nvisudo -cf /etc/sudoers.d/hq",
"note": "В ALT Linux по умолчанию права на /usr/bin/sudo закрыты для обычных пользователей (режим wheelonly) — команда control sudo public разрешает запуск sudo доменным пользователям из /etc/sudoers.d/hq."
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
"code": "su - hquser1 -c "sudo -n id""
},
{
"node": "HQ-CLI",
"note": "ОТКАЗ — другой команды нет в списке",
"code": "su - hquser1 -c "sudo -n useradd zz""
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
"desc": "Два неподключённых и неразмеченных диска по 1 ГБ собираются утилитой mdadm в массив уровня 0 с именем устройства md0; конфигурация массива — в /etc/mdadm.conf, файловая система ext4, автомонтирование в /raid. Уровень 0 — это объём и скорость без отказоустойчивости: выйдет один диск, данные теряются. Типовые ошибки: Форматируют /dev/sdb вместо /dev/md0. Забывают --run при создании массива (интерактивный запрос) или не записывают ARRAY в /etc/mdadm.conf — после reboot массив собирается как md127 и /raid не монтируется.",
"blocks": [
{
"title": "Посмотреть диски: должны быть 1 ГБ, не смонтированы, не размечены",
"node": "HQ-SRV",
"code": "lsblk\nblkid"
},
{
"title": "Собрать массив и сохранить в mdadm.conf",
"node": "HQ-SRV",
"code": "apt-get install -y mdadm\nmdadm --create --verbose --run /dev/md0 -l 0 -n 2 /dev/sdb /dev/sdc\necho "DEVICE partitions" > /etc/mdadm.conf\nmdadm --detail --scan --verbose | tee -a /etc/mdadm.conf",
"note": "-l 0 — уровень, -n 2 — число дисков, --run — запуск без интерактивного подтверждения. Имена /dev/sdb /dev/sdc берутся из lsblk: на virtio-дисках это будут /dev/vdb и /dev/vdc — подставь свои."
},
{
"title": "Файловая система и автомонтирование",
"node": "HQ-SRV",
"code": "mkfs.ext4 -F /dev/md0\nmkdir -p /raid\ncp -a /etc/fstab /etc/fstab.bak\nsed -i '\#[[:space:]]/raid[[:space:]]#d' /etc/fstab\necho '/dev/md0 /raid ext4 defaults 0 0' >> /etc/fstab"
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
"desc": "Общий ресурс /raid/nfs с rw ИСКЛЮЧИТЕЛЬНО для сети в сторону HQ-CLI. На клиенте настраивается автомонтирование в /mnt/nfs через /etc/fstab с опцией _netdev (проверенный способ из методички). Типовые ошибки: Экспорт для сети 192.168.200.0/24 «как в примере» вместо своей /28 — доступ получают чужие адреса, и это нарушение условия. На клиенте монтируют без _netdev — при недоступном сервере загрузка висит.",
"blocks": [
{
"title": "Пакеты и ресурс",
"node": "HQ-SRV",
"code": "apt-get install -y nfs-server nfs-utils\nmkdir -p /raid/nfs\nchmod 777 /raid/nfs\ncat > /etc/exports <<'EOF'\n/raid/nfs  {{HQ_RTR_V200.net}}/{{HQ_RTR_V200.pfx}}(rw,sync,no_subtree_check,no_root_squash)\nEOF"
},
{
"title": "Запуск сервера",
"node": "HQ-SRV",
"code": "exportfs -arv\nsystemctl enable --now nfs-server\nshowmount -e localhost"
},
{
"title": "Пакеты и точка монтирования на клиенте",
"node": "HQ-CLI",
"code": "apt-get install -y nfs-utils nfs-clients\nmkdir -p /mnt/nfs\nchmod -R 777 /mnt/nfs"
},
{
"title": "Автомонтирование через /etc/fstab с _netdev",
"node": "HQ-CLI",
"code": "cp -a /etc/fstab /etc/fstab.bak\nsed -i '\#[[:space:]]/mnt/nfs[[:space:]]#d' /etc/fstab\necho '{{HQ_SRV.ip}}:/raid/nfs /mnt/nfs nfs defaults,netdev 0 0' >> /etc/fstab"
},
{
"title": "Применить и проверить",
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
"desc": "Сервер времени — ISP: вышестоящий NTP на выбор участника, стратум сервера 5. Клиенты ровно четыре: HQ-SRV, HQ-CLI, BR-RTR, BR-SRV. HQ-RTR и BR-FW в списке нет — настраивать их не нужно. Типовые ошибки: Без local stratum 5 ISP без внешнего NTP клиентам не отвечает. На клиентах забывают закомментировать стандартные внешние пулы (#pool), из-за чего машины пытаются лезть в интернет вместо ISP. В ALT Linux нет service iptables save — используется iptables-save > /etc/sysconfig/iptables.",
"blocks": [
{
"title": "Конфиг сервера",
"node": "ISP",
"code": "apt-get install -y chrony\ncat > /etc/chrony.conf <<'EOF'\npool {{NTP_POOL}} iburst\nlocal stratum 5\nallow all\nEOF"
},
{
"title": "Перезапуск и разрешение NTP (сохранение iptables для ALT)",
"node": "ISP",
"code": "systemctl enable --now chronyd\nsystemctl restart chronyd\niptables -C INPUT -p udp --dport 123 -j ACCEPT 2>/dev/null || iptables -A INPUT -p udp --dport 123 -j ACCEPT\niptables-save > /etc/sysconfig/iptables\nsystemctl enable --now iptables"
},
{
"title": "Клиент: источник — интерфейс ISP со стороны HQ",
"node": "HQ-SRV",
"code": "apt-get install -y chrony\nsed -i 's/^pool /#pool /g' /etc/chrony.conf\ngrep -q '{{ISP_HQ.ip}}' /etc/chrony.conf || echo "server {{ISP_HQ.ip}} iburst" >> /etc/chrony.conf\nsystemctl enable --now chronyd\nsystemctl restart chronyd"
},
{
"title": "Клиент",
"node": "HQ-CLI",
"code": "apt-get install -y chrony\nsed -i 's/^pool /#pool /g' /etc/chrony.conf\ngrep -q '{{ISP_HQ.ip}}' /etc/chrony.conf || echo "server {{ISP_HQ.ip}} iburst" >> /etc/chrony.conf\nsystemctl enable --now chronyd\nsystemctl restart chronyd"
},
{
"title": "Клиент: интерфейс ISP со стороны BR",
"node": "BR-RTR",
"code": "apt-get install -y chrony\nsed -i 's/^pool /#pool /g' /etc/chrony.conf\ngrep -q '{{ISP_BR.ip}}' /etc/chrony.conf || echo "server {{ISP_BR.ip}} iburst" >> /etc/chrony.conf\nsystemctl enable --now chronyd\nsystemctl restart chronyd"
},
{
"title": "Клиент: путь к ISP через экран",
"node": "BR-SRV",
"code": "apt-get install -y chrony\nsed -i 's/^pool /#pool /g' /etc/chrony.conf\ngrep -q '{{ISP_BR.ip}}' /etc/chrony.conf || echo "server {{ISP_BR.ip}} iburst" >> /etc/chrony.conf\nsystemctl enable --now chronyd\nsystemctl restart chronyd",
"note": "BR-SRV идёт к ISP через BR-FW и BR-RTR. Если источник не появляется, а маршрутизация есть — смотри, не отсекает ли BR-FW UDP 123."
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
"desc": "Файл инвентаря должен включать HQ-SRV, HQ-CLI, HQ-RTR и BR-RTR; рабочий каталог — /etc/ansible; все машины отвечают pong без предупреждений и ошибок. «Без предупреждений» означает выключенную проверку ключа, interpreter_python = auto_silent и заранее разосланный ключ. Типовые ошибки: BR-SRV в инвентарь не входит — по заданию только четыре перечисленные машины. На HQ-CLI стандартный порт SSH — 22 (а не {{SSH_PORT}}). При наличии старых ключей в ~/.ssh ssh-copy-id требует флаг -o PubkeyAuthentication=no.",
"blocks": [
{
"title": "Пакеты",
"node": "BR-SRV",
"code": "apt-get update && apt-get install -y ansible sshpass\nmkdir -p /etc/ansible/PC-INFO\nansible --version | head -3"
},
{
"title": "ansible.cfg",
"node": "BR-SRV",
"code": "cat > /etc/ansible/ansible.cfg <<'EOF'\n[defaults]\ninventory          = /etc/ansible/hosts\nhost_key_checking  = False\ninterpreter_python = auto_silent\nremote_user        = sshuser\nprivate_key_file   = /root/.ssh/id_rsa\nEOF"
},
{
"title": "Инвентарь: четыре узла",
"node": "BR-SRV",
"code": "cat > /etc/ansible/hosts <<'EOF'\n[all]\nhq-srv.{{DOMAIN}}  ansible_host={{HQ_SRV.ip}}     ansible_user=sshuser   ansible_port={{SSH_PORT}}\nhq-cli.{{DOMAIN}}  ansible_host={{HQ_CLI.ip}}     ansible_user=sshuser   ansible_port=22\nhq-rtr.{{DOMAIN}}  ansible_host={{HQ_RTR_WAN.ip}} ansible_user=net_admin ansible_port=22\nbr-rtr.{{DOMAIN}}  ansible_host={{BR_RTR_WAN.ip}} ansible_user=net_admin ansible_port=22\nEOF",
"note": "Указание ansible_host гарантирует подключение по IP даже при сбоях DNS, а на HQ-CLI порт SSH стандартный (22)."
},
{
"title": "Ключ и рассылка",
"node": "BR-SRV",
"code": "ssh-keygen -t rsa -b 4096 -N "" -f /root/.ssh/id_rsa\nssh-copy-id -o PubkeyAuthentication=no -p {{SSH_PORT}} sshuser@{{HQ_SRV.ip}}\nssh-copy-id -o PubkeyAuthentication=no -p 22 sshuser@{{HQ_CLI.ip}}\nssh-copy-id -o PubkeyAuthentication=no net_admin@{{HQ_RTR_WAN.ip}}\nssh-copy-id -o PubkeyAuthentication=no net_admin@{{BR_RTR_WAN.ip}}",
"note": "Флаг -o PubkeyAuthentication=no заставляет ssh-copy-id сразу запросить пароль и избежать ошибки Too many authentication failures."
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
"code": "ansible all -m command -a "hostname -f" -o"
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
"desc": "Стек из двух контейнеров — приложение и база. В ALT ставят docker-engine и docker-compose-v2, ISO монтируют в /mnt, образы импортируют из /mnt/docker, параметры берут из readme.txt рядом с ними. Требование: приложение доступно снаружи на 8080, поднимается само после перезагрузки и сохраняет записи в БД. Типовые ошибки: Указывают теги site_latest вместо site:latest и mariadb_latest вместо mariadb:10.11 (после docker load они импортируются именно с двоеточием). Внутренний порт приложения FastAPI/Uvicorn — 8000 (нужен проброс 8080:8000), переменные БД: DB_TYPE=maria, DB_PASS и MARIADB*. Без named volume db_data после перезапуска контейнера записи из БД пропадают.",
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
"title": "compose.yaml с точными переменными и постоянным томом db_data",
"node": "BR-SRV",
"code": "mkdir -p /opt/docker && cd /opt/docker\ncat > /opt/docker/compose.yaml <<'EOF'\nservices:\n  tespapp:\n    image: site:latest\n    container_name: tespapp\n    restart: always\n    ports:\n      - "8080:8000"\n    environment:\n      DB_TYPE: maria\n      DB_HOST: db\n      DB_PORT: "3306"\n      DB_NAME: appdb_maria\n      DB_USER: webapp\n      DB_PASS: {{PASS}}\n    depends_on:\n      - db\n  db:\n    image: mariadb:10.11\n    container_name: db\n    restart: always\n    volumes:\n      - db_data:/var/lib/mysql\n    environment:\n      MARIADB_ROOT_PASSWORD: {{PASS}}\n      MARIADB_DATABASE: appdb_maria\n      MARIADB_USER: webapp\n      MARIADB_PASSWORD: {{PASS}}\n\nvolumes:\n  db_data:\nEOF",
"note": "Контейнер приложения слушает порт 8000 (проброс 8080:8000), ожидает DB_TYPE: maria и DB_PASS, а образ базы mariadb:10.11 использует переменные MARIADB_* и том db_data для сохранения записей после reboot."
},
{
"title": "Запуск стека и проверка",
"node": "BR-SRV",
"code": "cd /opt/docker\ndocker compose up -d\nsleep 12\ndocker compose ps\ncurl -sI http://localhost:8080 | head -5",
"note": "При первом запуске с пустым томом db_data MariaDB инициализирует таблицы ~10-15 секунд — после этого сайт «Все студенты» отвечает на http://{{BR_SRV.ip}}:8080. Не забудь добавить 3 тестовые записи через браузер перед перезагрузкой!"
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
"note": "uvicorn отвечает на 8080",
"code": "curl -sI http://localhost:8080 | head -3"
},
{
"node": "BR-SRV",
"note": "после перезагрузки 3 записи и приложение на месте — отдельный критерий",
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
"title": "Веб-приложение на HQ-SRV: Apache + MariaDB + дамп db",
"nodes": [
"HQ-SRV"
],
"desc": "В ALT весь стек одной кнопкой — пакет lamp-server (Apache + PHP + MariaDB). Служба веб-сервера в ALT называется httpd2, а клиент базы — mariadb. В готовом index.php с диска зашиты реквизиты подключения: база db, пользователь user, пароль password. Типовые ошибки: Создают базу webdb вместо db или другого пользователя вместо user/password — скрипт index.php не может подключиться к MySQL. Забывают скопировать logo.png рядом с index.php в /var/www/html/.",
"blocks": [
{
"title": "Установить стек",
"node": "HQ-SRV",
"code": "apt-get install -y lamp-server\nsystemctl enable --now mariadb\nsystemctl enable --now httpd2"
},
{
"title": "Файлы приложения в каталог веб-сервера",
"node": "HQ-SRV",
"code": "mount /dev/sr0 /mnt/ 2>/dev/null || true\nls /mnt/web/\ncp /mnt/web/index.php /var/www/html/\ncp /mnt/web/logo.png /var/www/html/ 2>/dev/null\ncp -r /mnt/web/images /var/www/html/ 2>/dev/null\nls -l /var/www/html/"
},
{
"title": "Посмотреть реквизиты в index.php и создать базу db",
"node": "HQ-SRV",
"code": "head -n 10 /var/www/html/index.php\nmariadb -u root -e "CREATE DATABASE IF NOT EXISTS db; CREATE USER IF NOT EXISTS 'user'@'localhost' IDENTIFIED BY 'password'; GRANT ALL PRIVILEGES ON db.* TO 'user'@'localhost'; FLUSH PRIVILEGES;"",
"note": "В стандартном index.php с диска указаны $dbname = "db", \(username=\"{u}ser\"{,}\)password = "password". Если в твоём варианте в head -n 10 другие значения — подставь их."
},
{
"title": "Импорт дампа и перезапуск",
"node": "HQ-SRV",
"code": "mariadb -u root db < /mnt/web/dump.sql\nmariadb -u root -D db -e "SHOW TABLES;"\nsystemctl restart mysqld httpd2",
"note": "Если dump.sql в кодировке UTF-16 (проверяется командой file /mnt/web/dump.sql), сначала конвертируй: iconv -f UTF-16LE -t UTF-8 /mnt/web/dump.sql -o /tmp/dump.sql и импортируй /tmp/dump.sql."
}
],
"checks": [
{
"node": "HQ-SRV",
"note": "страница приложения «Задание 7 модуль 2», без ошибки подключения к БД",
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
"code": "mariadb -u user -ppassword -D db -e "SELECT * FROM employees;""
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
"desc": "Четыре проброса: 8080 → веб-приложение на HQ-SRV (на HQ-RTR), 8080 → testapp на BR-SRV (на BR-RTR), и порт {{SSH_PORT}} → {{SSH_PORT}} на оба сервера для внешнего SSH. На Linux это DNAT в цепочке PREROUTING, разрешение в FORWARD (включая ESTABLISHED,RELATED) и сохранение через iptables-save. Типовые ошибки: Только DNAT без FORWARD — соединение висит. Используют несуществующий service iptables save вместо iptables-save > /etc/sysconfig/iptables и забывают systemctl enable --now iptables — после перезагрузки пробросы пропадают.",
"blocks": [
{
"title": "8080 → HQ-SRV:80 и {{SSH_PORT}} → HQ-SRV",
"node": "HQ-RTR",
"code": "iptables -t nat -A PREROUTING -i {{IF_HQRTR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{HQ_SRV.ip}}:80\niptables -A FORWARD -d {{HQ_SRV.ip}} -p tcp --dport 80 -j ACCEPT\niptables -t nat -A PREROUTING -i {{IF_HQRTR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{HQ_SRV.ip}}:{{SSH_PORT}}\niptables -A FORWARD -d {{HQ_SRV.ip}} -p tcp --dport {{SSH_PORT}} -j ACCEPT\niptables -C FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -I FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT\niptables-save > /etc/sysconfig/iptables\nsystemctl enable --now iptables",
"note": "Веб-приложение на HQ-SRV слушает 80, снаружи его просят на 8080 — отсюда разные порты в DNAT. Правило ESTABLISHED,RELATED гарантирует прохождение ответного трафика обратно."
},
{
"title": "8080 → BR-SRV и {{SSH_PORT}} → BR-SRV",
"node": "BR-RTR",
"code": "iptables -t nat -A PREROUTING -i {{IF_BRRTR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{BR_SRV.ip}}:8080\niptables -A FORWARD -d {{BR_SRV.ip}} -p tcp --dport 8080 -j ACCEPT\niptables -t nat -A PREROUTING -i {{IF_BRRTR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{BR_SRV.ip}}:{{SSH_PORT}}\niptables -A FORWARD -d {{BR_SRV.ip}} -p tcp --dport {{SSH_PORT}} -j ACCEPT\niptables -C FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -I FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT\niptables-save > /etc/sysconfig/iptables\nsystemctl enable --now iptables",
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
"desc": "Отдельный проверяемый пункт: установить удобным способом и отметить в отчёте. В ветке p11 ALT Linux пакет yandex-browser-stable есть напрямую в основном репозитории. Типовые ошибки: rpm -ivh без зависимостей ставится, но не запускается — apt-get install решает зависимости сам.",
"blocks": [
{
"title": "Установка из репозитория",
"node": "HQ-CLI",
"code": "apt-get update && apt-get install -y yandex-browser-stable\nrpm -q yandex-browser-stable"
},
{
"title": "Если пакета нет в зеркале — через eepm",
"node": "HQ-CLI",
"code": "apt-get install -y eepm && eepm play yandex-browser",
"note": "Утилита eepm (epm play yandex-browser) сама скачает официальный пакет Яндекса и перепакует его под ALT Linux, если базовый репозиторий недоступен."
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
