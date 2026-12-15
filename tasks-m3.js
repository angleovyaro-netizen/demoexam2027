// Модуль 3. КИМ 09.02.06-1-2027, Том 1 (ALT Linux, стенд с BR-FW).
// {{KEY}} и {{KEY.ip|net|mask|pfx|rev}} подставляются из панели «Мой вариант».
window.TASKS_M3 = [
{
"id": "m3t1",
"num": "3.1",
"title": "Импорт пользователей в домен скриптом import.sh",
"nodes": [
"BR-SRV",
"HQ-CLI"
],
"desc": "В корневой директории Additional.iso лежат import.sh и users.csv. Скрипт принимает путь к csv первым аргументом (bash /root/import.sh /root/users.csv) и создаёт подразделения и пользователей с атрибутами. Проверка входа импортированного пользователя выполняется на клиентской машине HQ-CLI. Типовые ошибки: Запускают bash /root/import.sh без аргумента /root/users.csv — скрипт зависает в ожидании ввода. Забывают убрать символы переноса строк Windows (CRLF) через sed -i 's/\\r$//'. Пытаются проверить id <пользователь> на контроллере домена BR-SRV вместо клиента HQ-CLI.",
"blocks": [
{
"title": "Смонтировать ISO и скопировать скрипт с данными",
"node": "BR-SRV",
"code": "mount /dev/sr0 /mnt 2>/dev/null || true\nls -l /mnt/\nhead -5 /mnt/users.csv\ncat /mnt/import.sh\ncp /mnt/import.sh /mnt/users.csv /root/"
},
{
"title": "Убрать CRLF и выполнить импорт с передачей пути к CSV",
"node": "BR-SRV",
"code": "cd /root\nsed -i 's/\r$//' /root/users.csv /root/import.sh\nbash /root/import.sh /root/users.csv",
"note": "Скрипт требует путь к csv-файлу первым аргументом ($1). Предварительный sed убирает Windows-переносы строк \(\r{.}\)"
},
{
"title": "Проверить, что объекты появились в AD",
"node": "BR-SRV",
"code": "samba-tool ou list\nsamba-tool user list | tail -20\nsamba-tool group list | tail -10"
},
{
"title": "Проверить вход импортированного пользователя на клиенте",
"node": "HQ-CLI",
"code": "kinit Administrator@{{REALM}}\nklist\nid noah.house\nsu - noah.house -c "id"",
"note": "Проверку id и su - выполняй именно на клиенте HQ-CLI (где настроен SSSD), подставив любого пользователя из users.csv (например, noah.house)."
}
],
"checks": [
{
"node": "BR-SRV",
"note": "атрибуты из csv перенесены",
"code": "samba-tool user show noah.house | head -15"
},
{
"node": "HQ-CLI",
"note": "SSSD видит пользователя",
"code": "getent passwd noah.house"
},
{
"node": "HQ-CLI",
"note": "вход под импортированной учётной записью",
"code": "su - noah.house -c "id""
}
]
},
{
"id": "m3t2",
"num": "3.2",
"title": "Обратный прокси-сервер nginx на ISP",
"nodes": [
"ISP"
],
"desc": "По доменным именам клиент должен попадать на нужные приложения: web.au-team.irpo → веб-приложение на HQ-SRV, docker.au-team.irpo → testapp в Docker на BR-SRV. В ALT конфиг nginx лежит в sites-available.d, и его нужно активировать символической ссылкой в sites-enabled.d. Типовые ошибки: Забытая символическая ссылка в sites-enabled.d — конфиг не применяется, nginx -t молчит, а сайт не открывается.",
"blocks": [
{
"title": "Установить nginx",
"node": "ISP",
"code": "apt-get install -y nginx"
},
{
"title": "Конфиг реверс-прокси",
"node": "ISP",
"code": "cat > /etc/nginx/sites-available.d/default.conf <<'EOF'\nserver {\n    listen 80;\n    server_name web.{{DOMAIN}};\n    location / {\n        proxy_pass http://{{HQ_RTR_WAN.ip}}:8080;\n        proxy_set_header Host host;\n    }\n}\nserver {\n    listen 80;\n    server_name docker.{{DOMAIN}};\n    location / {\n        proxy_pass http://{{BR_RTR_WAN.ip}}:8080;\n        proxy_set_header Hosthost;\n    }\n}\nEOF",
"note": "Прокси смотрит на внешние адреса роутеров, потому что до приложений ведут пробросы 8080 из пункта 2.8."
},
{
"title": "Активировать конфиг и запустить",
"node": "ISP",
"code": "ln -sf /etc/nginx/sites-available.d/default.conf /etc/nginx/sites-enabled.d/\nnginx -t\nsystemctl enable --now nginx"
},
{
"title": "Добавить A-записи web и docker в DNS на BR-SRV",
"node": "BR-SRV",
"code": "samba-tool dns add 127.0.0.1 {{DOMAIN}} web A {{ISP_HQ.ip}} -U Administrator%{{PASS}}\nsamba-tool dns add 127.0.0.1 {{DOMAIN}} docker A {{ISP_HQ.ip}} -U Administrator%{{PASS}}",
"note": "Добавление A-записей напрямую в DNS контроллера домена позволяет всем доменным машинам (включая HQ-CLI) автоматически разрешать web.{{DOMAIN}} и docker.{{DOMAIN}} без правки /etc/hosts."
}
],
"checks": [
{
"node": "ISP",
"note": "nginx слушает 80",
"code": "ss -tlnp | grep :80"
},
{
"node": "HQ-CLI",
"note": "HTTP от приложения HQ-SRV",
"code": "curl -sI http://web.{{DOMAIN}}/ | head -3"
},
{
"node": "HQ-CLI",
"note": "HTTP от testapp",
"code": "curl -sI http://docker.{{DOMAIN}}/ | head -3"
},
{
"node": "ISP",
"note": "нет 502 / upstream refused",
"code": "tail -20 /var/log/nginx/error.log"
}
]
},
{
"id": "m3t3",
"num": "3.3",
"title": "Web-based аутентификация на ISP для web.au-team.irpo",
"nodes": [
"ISP"
],
"desc": "Клиенту предлагают ввести данные: логин WEB, пароль из условия; хранилище учётных записей — файл /etc/nginx/.htpasswd. Утилита htpasswd в ALT приезжает в лёгком пакете apache2-base. Типовые ошибки: Оставляют права 600 на /etc/nginx/.htpasswd (или ошибаются в раскладке при вводе пароля) — nginx не может прочитать файл и отклоняет любой пароль. Используй htpasswd -bc и chmod 644.",
"blocks": [
{
"title": "Создать пользователя WEB и выставить права на .htpasswd",
"node": "ISP",
"code": "apt-get install -y apache2-base\nhtpasswd -bc /etc/nginx/.htpasswd WEB '{{PASS}}'\nchmod 644 /etc/nginx/.htpasswd\ncat /etc/nginx/.htpasswd"
},
{
"title": "Включить auth_basic в конфиге web.{{DOMAIN}}",
"node": "ISP",
"code": "sed -i '/server_name.web\.{{DOMAIN}}/,/location \// s|location / {|location / {\n        auth_basic "Authorized access";\n        auth_basic_user_file /etc/nginx/.htpasswd;|' /etc/nginx/sites-available.d/default.conf\nnginx -t && systemctl restart nginx",
"note": "Команда автоматически вставляет auth_basic и auth_basic_user_file строго в секцию сервера web.{{DOMAIN}}, не затрагивая docker.{{DOMAIN}}."
}
],
"checks": [
{
"node": "HQ-CLI",
"note": "HTTP/1.1 401 Unauthorized",
"code": "curl -sI http://web.{{DOMAIN}}/ | head -1"
},
{
"node": "HQ-CLI",
"note": "200",
"code": "curl -s -u WEB:{{PASS}} -o /dev/null -w "%{http_code}\n" http://web.{{DOMAIN}}/"
},
{
"node": "HQ-CLI",
"note": "200 без аутентификации",
"code": "curl -sI http://docker.{{DOMAIN}}/ | head -1"
}
]
},
{
"id": "m3t4",
"num": "3.4",
"title": "Центр сертификации на HQ-SRV: ГОСТ-сертификаты и https",
"nodes": [
"HQ-SRV",
"ISP",
"HQ-CLI"
],
"desc": "Требования: отечественные алгоритмы шифрования, сертификаты серверов на 30 дней, доверие к сертификату ЦС на HQ-CLI, перевод прокси на https с ГОСТ и открытие в Яндекс Браузере. Типовые ошибки: Не установлен пакет openssl-gost-engine на HQ-SRV, ISP и HQ-CLI (без него nginx падает с no cipher match). При интерактивном опросе openssl req проскакивает пустой CN — используй неинтерактивный флаг -subj. На HQ-CLI сертификат ca.crt ставят только под root — нужно ставить и в mRoot, и в uRoot обычного пользователя user, а в Яндекс Браузере включить ГОСТ-шифрование в настройках.",
"blocks": [
{
"title": "Установить и включить поддержку ГОСТ в OpenSSL",
"node": "HQ-SRV",
"code": "apt-get update && apt-get install -y openssl openssl-gost-engine\ncontrol openssl-gost enabled\nopenssl engine -t gost"
},
{
"title": "Ключ и сертификат ЦС (CN = au-team Root CA)",
"node": "HQ-SRV",
"code": "mkdir -p /etc/pki/gost && cd /etc/pki/gost\nopenssl genpkey -algorithm gost2012_256 -pkeyopt paramset:TCB -out ca.key\nopenssl req -new -x509 -md_gost12_256 -days 90 -key ca.key -out ca.crt -subj "/C=RU/CN=au-team Root CA"\nopenssl x509 -in ca.crt -noout -subject -dates",
"note": "Ключ ЦС — с параметром TCB, сертификат ЦС на 90 дней, флаг -subj гарантирует точный CN=au-team Root CA без ошибок ручного ввода."
},
{
"title": "Сертификат на 30 дней для web.au-team.irpo",
"node": "HQ-SRV",
"code": "cd /etc/pki/gost\nopenssl genpkey -algorithm gost2012_256 -pkeyopt paramset:A -out web.{{DOMAIN}}.key\nopenssl req -new -md_gost12_256 -key web.{{DOMAIN}}.key -out web.{{DOMAIN}}.csr -subj "/C=RU/CN=web.{{DOMAIN}}"\nopenssl x509 -req -in web.{{DOMAIN}}.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out web.{{DOMAIN}}.crt -days 30\nopenssl x509 -in web.{{DOMAIN}}.crt -noout -dates -subject"
},
{
"title": "Сертификат на 30 дней для docker.au-team.irpo",
"node": "HQ-SRV",
"code": "cd /etc/pki/gost\nopenssl genpkey -algorithm gost2012_256 -pkeyopt paramset:A -out docker.{{DOMAIN}}.key\nopenssl req -new -md_gost12_256 -key docker.{{DOMAIN}}.key -out docker.{{DOMAIN}}.csr -subj "/C=RU/CN=docker.{{DOMAIN}}"\nopenssl x509 -req -in docker.{{DOMAIN}}.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out docker.{{DOMAIN}}.crt -days 30\nopenssl x509 -in docker.{{DOMAIN}}.crt -noout -dates -subject"
},
{
"title": "Подготовить SSH и ГОСТ на ISP",
"node": "ISP",
"code": "apt-get update && apt-get install -y openssl openssl-gost-engine\ncontrol openssl-gost enabled\nsed -i 's/^#PermitRootLogin./PermitRootLogin yes/' /etc/openssh/sshd_config\nsystemctl enable --now sshd",
"note": "На ISP по умолчанию не установлен openssl-gost-engine (без него nginx не примет ГОСТ-шифр) и выключен sshd (нужен для scp сертификатов)."
},
{
"title": "Передать ключи и сертификаты на ISP",
"node": "HQ-SRV",
"code": "cd /etc/pki/gost\nscp *.key *.crt root@{{ISP_HQ.ip}}:/etc/nginx/"
},
{
"title": "Настроить HTTPS с ГОСТ и редирект с 80 порта на ISP",
"node": "ISP",
"code": "cat > /etc/nginx/sites-available.d/default.conf <<'EOF'\nserver {\n    listen 80;\n    server_name web.{{DOMAIN}} docker.{{DOMAIN}};\n    return 301 https://hostrequest_uri;\n}\nserver {\n    listen 443 ssl;\n    server_name web.{{DOMAIN}};\n    ssl_certificate /etc/nginx/web.{{DOMAIN}}.crt;\n    ssl_certificate_key /etc/nginx/web.{{DOMAIN}}.key;\n    ssl_ciphers GOST2012-KUZNYECHIK-KUZNYECHIKOMAC;\n    ssl_protocols TLSv1.2;\n    ssl_prefer_server_ciphers on;\n    location / {\n        proxy_pass http://{{HQ_RTR_WAN.ip}}:8080;\n        auth_basic "Authorized access";\n        auth_basic_user_file /etc/nginx/.htpasswd;\n    }\n}\nserver {\n    listen 443 ssl;\n    server_name docker.{{DOMAIN}};\n    ssl_certificate /etc/nginx/docker.{{DOMAIN}}.crt;\n    ssl_certificate_key /etc/nginx/docker.{{DOMAIN}}.key;\n    ssl_ciphers GOST2012-KUZNYECHIK-KUZNYECHIKOMAC;\n    ssl_protocols TLSv1.2;\n    ssl_prefer_server_ciphers on;\n    location / {\n        proxy_pass http://{{BR_RTR_WAN.ip}}:8080;\n    }\n}\nEOF\nnginx -t && systemctl restart nginx",
"note": "Секция на 80 порту автоматически перенаправляет запросы на https://, даже если пользователь не ввёл протокол в адресной строке."
},
{
"title": "Доверие к ca.crt и ГОСТ-движок на HQ-CLI",
"node": "HQ-CLI",
"code": "apt-get update && apt-get install -y openssl openssl-gost-engine newt52\ncontrol openssl-gost enabled\nscp root@{{ISP_HQ.ip}}:/etc/nginx/ca.crt /etc/pki/ca-trust/source/anchors/\nupdate-ca-trust"
},
{
"title": "Установить КриптоПро CSP 5 и добавить ca.crt в хранилища",
"node": "HQ-CLI",
"code": "scp -P {{SSH_PORT}} sshuser@{{HQ_SRV.ip}}:/mnt/Cryptopro-linux-amd64.tgz /tmp/\ntar xzf /tmp/Cryptopro-linux-amd64.tgz -C /tmp/\nbash /tmp/linux-amd64*/install_gui.sh\n# в мастере отметить «Import OS root certificates into CSP» и нажать  на лицензии\n/opt/cprocsp/bin/amd64/certmgr -install -store mRoot -file /etc/pki/ca-trust/source/anchors/ca.crt\nsu - user -c "/opt/cprocsp/bin/amd64/certmgr -install -store uRoot -file /etc/pki/ca-trust/source/anchors/ca.crt"",
"note": "Обязательно ставь ca.crt и в mRoot, и в uRoot от имени пользователя user (под которым запущен браузер)."
},
{
"title": "Включить ГОСТ в Яндекс Браузере и открыть сайты",
"node": "HQ-CLI",
"code": "# В Яндекс Браузере: Настройки (Settings) → Системные (System)\n# Включить: Connect to sites that use State Standard (GOST) encryption\n# Перезапустить браузер и открыть:\n# https://web.{{DOMAIN}} (логин WEB, пароль {{PASS}})\n# https://docker.{{DOMAIN}}",
"manual": true
}
],
"checks": [
{
"node": "HQ-SRV",
"note": "notAfter — ровно через 30 дней",
"code": "openssl x509 -in /etc/pki/gost/web.{{DOMAIN}}.crt -noout -dates"
},
{
"node": "HQ-CLI",
"note": "Verify return code: 0 (ok) и шифр Кузнечик",
"code": "echo | openssl s_client -connect {{ISP_HQ.ip}}:443 -servername web.{{DOMAIN}} -cipher GOST2012-KUZNYECHIK-KUZNYECHIKOMAC 2>&1 | grep -E "Protocol|Cipher|Verify return code""
}
]
},
{
"id": "m3t5",
"num": "3.5",
"title": "atop на HQ-SRV: сбор с интервалом 7 минут",
"nodes": [
"HQ-SRV"
],
"desc": "atop должен непрерывно собирать состояние сервера с интервалом 7 минут (420 секунд). В ALT Linux p11 юнит atop.service читает параметры из /etc/default/atop (LOGINTERVAL=420, LOGOPTS=\"-a\"), а не из /etc/atop/atop.conf. Типовые ошибки: Создают несуществующий /etc/atop/atop.conf или /etc/sysconfig/atop — сервис игнорирует их и запускается со стандартным интервалом 600.",
"blocks": [
{
"title": "Установить atop и задать интервал 420 в /etc/default/atop",
"node": "HQ-SRV",
"code": "apt-get install -y atop\ncat > /etc/default/atop <<'EOF'\nLOGOPTS="-a"\nLOGINTERVAL=420\nLOGGENERATIONS=28\nLOGPATH=/var/log/atop\nEOF",
"note": "7 минут = 420 секунд. Именно /etc/default/atop указан как EnvironmentFile в /usr/lib/systemd/system/atop.service."
},
{
"title": "Запустить службу и проверить аргументы процесса",
"node": "HQ-SRV",
"code": "systemctl enable --now atop\nsystemctl restart atop\nps aux | grep "[a]top"\nls -lh /var/log/atop/ | tail -5"
}
],
"checks": [
{
"node": "HQ-SRV",
"note": "enabled",
"code": "systemctl is-enabled atop"
},
{
"node": "HQ-SRV",
"note": "в строке запуска видны ключ -a и интервал 420",
"code": "ps aux | grep "[a]top""
},
{
"node": "HQ-SRV",
"note": "история читается",
"code": "atop -r /var/log/atop/atop_$(date +%Y%m%d) -M 2>/dev/null | head -5"
}
]
},
{
"id": "m3t6",
"num": "3.6",
"title": "Принт-сервер CUPS: виртуальный PDF-принтер",
"nodes": [
"HQ-SRV",
"HQ-CLI"
],
"desc": "На HQ-SRV публикуется виртуальный PDF-принтер Cups-PDF, на HQ-CLI он подключается как HQ-PDF и назначается принтером по умолчанию. Типовые ошибки: Пытаются установить несуществующий пакет cups-client (в ALT все утилиты уже в пакете cups). Забывают запустить службу cups на клиенте (systemctl enable --now cups) и открыть удалённый доступ на сервере (cupsctl --remote-any --share-printers). На клиенте остаётся локальный принтер Cups-PDF.",
"blocks": [
{
"title": "Установить и настроить CUPS-PDF на сервере",
"node": "HQ-SRV",
"code": "apt-get update && apt-get install -y cups cups-pdf\nsystemctl enable --now cups\ncupsctl --remote-any --share-printers\nlpadmin -p Cups-PDF -E -o printer-is-shared=true\nlpstat -p -d",
"note": "cupsctl --remote-any --share-printers автоматически открывает прослушивание сетевого интерфейса в cupsd.conf и разрешает общие принтеры."
},
{
"title": "Подключить сетевой принтер на клиенте и сделать по умолчанию",
"node": "HQ-CLI",
"code": "apt-get install -y cups\nsystemctl enable --now cups\nlpadmin -x Cups-PDF 2>/dev/null || true\nlpadmin -p HQ-PDF -v ipp://hq-srv.{{DOMAIN}}:631/printers/Cups-PDF -m everywhere -E\nlpadmin -d HQ-PDF\nlpstat -p -d",
"note": "Команда lpadmin -x Cups-PDF удаляет лишний локальный виртуальный принтер на клиенте, если он был создан ранее."
},
{
"title": "Пробная печать",
"node": "HQ-CLI",
"code": "echo "Test print from hq-cli" | lp -d HQ-PDF"
}
],
"checks": [
{
"node": "HQ-SRV",
"note": "Cups-PDF принимает задания, enabled",
"code": "lpstat -p"
},
{
"node": "HQ-CLI",
"note": "system default destination: HQ-PDF — принтер по умолчанию",
"code": "lpstat -d"
},
{
"node": "HQ-SRV",
"note": "файл stdin.pdf появился в /var/spool/cups-pdf/ANONYMOUS/",
"code": "ls -lh /var/spool/cups-pdf/ANONYMOUS/"
}
]
},
{
"id": "m3t7",
"num": "3.7",
"title": "Инвентаризация HQ-SRV и HQ-CLI ansible-плейбуком",
"nodes": [
"BR-SRV"
],
"desc": "Плейбук собирает имя компьютера и IP-адрес, лежит в /etc/ansible, отчёты пишет в поддиректорию PC-INFO в формате .yml, имя файла — короткое имя инвентаризированного компьютера (hq-srv.yml, hq-cli.yml). Типовые ошибки: В hosts: плейбука пишут короткие имена hq-srv,hq-cli, когда в /etc/ansible/hosts машины записаны как FQDN (hq-srv.{{DOMAIN}},hq-cli.{{DOMAIN}}) — плейбук пропускает все узлы. PC-INFO без mkdir не создаётся.",
"blocks": [
{
"title": "Взять заготовку из ISO",
"node": "BR-SRV",
"code": "mount /dev/sr0 /mnt 2>/dev/null || true\nls /mnt/playbook/\ncp /mnt/playbook/.yml /etc/ansible/ 2>/dev/null\nls -l /etc/ansible/.yml"
},
{
"title": "Плейбук get_hostname_address.yml",
"node": "BR-SRV",
"code": "cat > /etc/ansible/get_hostname_address.yml <<'EOF'\n- name: Get_hostname\n  hosts: hq-srv.{{DOMAIN}},hq-cli.{{DOMAIN}}\n  tasks:\n    - name: Save hostname ip\n      copy:\n        dest: /etc/ansible/PC-INFO/{{ '{{' }} ansible_hostname {{ '}}' }}.yml\n        content: |\n          Hostname: {{ '{{' }} ansible_hostname {{ '}}' }}\n          IP_Address: {{ '{{' }} ansible_default_ipv4.address {{ '}}' }}\n      delegate_to: localhost\nEOF",
"note": "Указаны полные имена хостов из /etc/ansible/hosts, а при копировании с сайта шаблон автоматически подставит чистые двойные фигурные скобки Jinja2."
},
{
"title": "Создать каталог отчётов и выполнить",
"node": "BR-SRV",
"code": "mkdir -p /etc/ansible/PC-INFO\ncd /etc/ansible\nansible-playbook get_hostname_address.yml"
}
],
"checks": [
{
"node": "BR-SRV",
"note": "hq-srv.yml и hq-cli.yml",
"code": "ls -l /etc/ansible/PC-INFO/"
},
{
"node": "BR-SRV",
"note": "заполненные Hostname и IP_Address",
"code": "head /etc/ansible/PC-INFO/*.yml"
}
]
},
{
"id": "m3t8",
"num": "3.8",
"title": "fail2ban на HQ-SRV: защита SSH от перебора",
"nodes": [
"HQ-SRV"
],
"desc": "Три числа: порт SSH ({{SSH_PORT}}), 3 неудачные авторизации, бан на 1 минуту. В ALT Linux p11 по умолчанию отсутствует rsyslog (работает только systemd-journald), поэтому для записи /var/log/auth.log обязательно устанавливается пакет rsyslog. Типовые ошибки: Не ставят rsyslog (rsyslogd: command not found) — файл /var/log/auth.log не создаётся и fail2ban не видит попытки входа. Указывают порт 22 вместо {{SSH_PORT}}.",
"blocks": [
{
"title": "Пакеты (включая rsyslog для записи auth.log)",
"node": "HQ-SRV",
"code": "apt-get install -y fail2ban iptables rsyslog\nsystemctl enable --now rsyslog"
},
{
"title": "Перевод sshd-логов в rsyslog",
"node": "HQ-SRV",
"code": "cp -a /etc/openssh/sshd_config /etc/openssh/sshd_config.bak\nsed -i -E 's/^[#[:space:]]SyslogFacility[[:space:]]+./SyslogFacility AUTHPRIV/' /etc/openssh/sshd_config\nsed -i -E 's/^[#[:space:]]LogLevel[[:space:]]+./LogLevel INFO/' /etc/openssh/sshd_config\ngrep -q '^SyslogFacility ' /etc/openssh/sshd_config || echo 'SyslogFacility AUTHPRIV' >> /etc/openssh/sshd_config\ngrep -q '^LogLevel ' /etc/openssh/sshd_config || echo 'LogLevel INFO' >> /etc/openssh/sshd_config\nsshd -t",
"note": "В ALT реальный путь /etc/openssh/sshd_config. Меняем только два параметра, не затрагивая Port {{SSH_PORT}}."
},
{
"title": "Секция authpriv в rsyslog",
"node": "HQ-SRV",
"code": "mkdir -p /etc/rsyslog.d\ncat > /etc/rsyslog.d/10-authpriv.conf <<'EOF'\nauthpriv.* /var/log/auth.log\nEOF\nrsyslogd -N1"
},
{
"title": "Jail для порта {{SSH_PORT}}",
"node": "HQ-SRV",
"code": "mkdir -p /etc/fail2ban/jail.d\ncat > /etc/fail2ban/jail.d/sshd.local <<'EOF'\n[sshd]\nenabled = true\nport = {{SSH_PORT}}\nlogpath = /var/log/auth.log\nbackend = %(sshd_backend)s\nmaxretry = 3\nbantime = 1m\nEOF"
},
{
"title": "Запуск",
"node": "HQ-SRV",
"code": "systemctl restart rsyslog\nsshd -t && systemctl restart sshd\nsystemctl enable --now fail2ban\nfail2ban-client status sshd",
"danger": true
}
],
"checks": [
{
"node": "HQ-SRV",
"note": "3",
"code": "fail2ban-client get sshd maxretry"
},
{
"node": "HQ-SRV",
"note": "60",
"code": "fail2ban-client get sshd bantime"
},
{
"node": "BR-SRV",
"note": "после третьей попытки адрес в бане",
"code": "ssh -p {{SSH_PORT}} wrong@{{HQ_SRV.ip}}"
},
{
"node": "HQ-SRV",
"note": "Currently banned: 1",
"code": "fail2ban-client status sshd"
}
]
},
{
"id": "m3t9",
"num": "3.9",
"title": "Резервное копирование директории HQ-SRV (Кибер Бэкап 18.5)",
"nodes": [
"HQ-SRV",
"HQ-CLI"
],
"desc": "На HQ-SRV разворачивают Кибер Бэкап 18.5 (Management Server + Agent for Linux), настраивают хранилище /backup и запускают план резервного копирования директории /etc. Установщик требует пакеты заголовков текущего ядра (kernel-headers-modules-6.12, gcc, make, dkms) для сборки модуля снапшотов snapapi26. Типовые ошибки: Запускают установщик без заголовков ядра — модуль snapapi26 не собирается. Ищут файл CyberBackup_18_64-bit.x86_64 вместо точного имени CyberBackup_18.5_64-bit.x86_64 на /dev/sr0. В веб-консоли пытаются создать план без активации пробной лицензии (Настройки → Лицензии → Запустить пробный период) или выбирают «Сетевая папка» вместо «Локальная папка».",
"blocks": [
{
"title": "Подготовка заголовков ядра и компилятора",
"node": "HQ-SRV",
"code": "uname -r\napt-get update\napt-get install -y kernel-headers-modules-6.12 kernel-source-6.12 gcc make dkms",
"note": "Если на сервере уже стоит актуальное ядро 6.12.x (проверь uname -r), обновлять ядро и перезагружать машину не требуется — достаточно поставить заголовки и компилятор под ветку 6.12."
},
{
"title": "Запуск установщика Кибер Бэкап 18.5 и создание /backup",
"node": "HQ-SRV",
"code": "mkdir -p /backup\nmount /dev/sr0 /mnt 2>/dev/null || true\nls /mnt/\nbash /mnt/CyberBackup_18.5_64-bit.x86_64",
"note": "В мастере установки выбери: Management Server, Agent for Linux, Bootable Media Builder; движок БД — Use built-in SQLite; порты по умолчанию — 7780 и 9877."
},
{
"title": "Активация триала и создание плана в веб-консоли",
"node": "HQ-CLI",
"code": "# Открыть в браузере: http://{{HQ_SRV.ip}}:9877\n# 1. Войти под учётной записью root HQ-SRV\n# 2. Настройки → Лицензии → Запустить пробный период\n# 3. Устройства → выбрать hq-srv.{{DOMAIN}} → Защита → Добавить план:\n#    - Выбор данных: Файлы/папки → /etc/\n#    - Место сохранения: Локальная папка → /backup/\n# 4. Нажать Применить / Создать и нажать «Запустить сейчас»",
"manual": true
}
],
"checks": [
{
"node": "HQ-SRV",
"note": "сервер управления слушает 9877",
"code": "ss -tlnp | grep 9877"
},
{
"node": "HQ-SRV",
"note": "службы продукта активны",
"code": "systemctl list-units | grep -iE "acronis|cyber""
},
{
"node": "HQ-SRV",
"note": "архив .tibx появился в /backup",
"code": "ls -lh /backup/"
}
]
},
{
"id": "m3t0",
"num": "3.0",
"title": "Итоговая проверка задания 3",
"nodes": [
"HQ-CLI",
"HQ-SRV",
"BR-SRV"
],
"desc": "Финальный прогон: импортированные пользователи, https на ГОСТ без предупреждений, веб-аутентификация, принтер по умолчанию, atop с интервалом 420, fail2ban и наличие резервной копии.",
"blocks": [
{
"title": "Сквозные проверки на клиенте",
"node": "HQ-CLI",
"code": "id noah.house\necho | openssl s_client -connect {{ISP_HQ.ip}}:443 -servername web.{{DOMAIN}} -cipher GOST2012-KUZNYECHIK-KUZNYECHIKOMAC 2>&1 | grep -E "Protocol|Cipher|Verify return code"\nlpstat -p -d",
"manual": true
},
{
"title": "Состояние служб на HQ-SRV",
"node": "HQ-SRV",
"code": "systemctl status atop fail2ban cups mysqld httpd2 --no-pager | grep Active\nps aux | grep "[a]top"\nfail2ban-client status sshd\nls -lh /backup/"
},
{
"title": "Проверка на BR-SRV",
"node": "BR-SRV",
"code": "head /etc/ansible/PC-INFO/*.yml\ndocker compose -f /opt/docker/compose.yaml ps\nsamba-tool user list | tail -10"
}
],
"checks": [
{
"node": "HQ-CLI",
"note": "принтер по умолчанию HQ-PDF",
"code": "lpstat -p -d"
},
{
"node": "HQ-SRV",
"note": "fail2ban активен на порту {{SSH_PORT}}",
"code": "fail2ban-client status sshd"
}
]
}
];
