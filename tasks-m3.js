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
  "desc": "В корневой директории Additional.iso лежат import.sh и users.csv. Скрипт сам создаёт пользователей с паролями и атрибутами и по ходу выводит информацию о каждом созданном пользователе и подразделении. Проверка — вход импортированного пользователя на HQ-CLI, в методичке её делают через ADMC, предварительно получив билет Kerberos. Типовые ошибки: Пароли в users.csv не проходят политику из задания 2 (минимум 8 символов) — часть пользователей не создаётся, а код возврата у скрипта может быть нулевой. Сравнивай `samba-tool user list | wc -l` до и после, а не только вывод скрипта.",
  "blocks": [
   {
    "title": "Смонтировать ISO и скопировать скрипт с данными",
    "node": "BR-SRV",
    "code": "mount /dev/sr0 /mnt\nls -l /mnt/\nhead -5 /mnt/users.csv\ncat /mnt/import.sh\ncp /mnt/import.sh /mnt/users.csv /root/"
   },
   {
    "title": "Выполнить импорт",
    "node": "BR-SRV",
    "code": "cd /root\nbash /root/import.sh",
    "note": "Скрипт выводит по строке на каждого созданного пользователя и подразделение — это и есть материал для отчёта. Если падает, сначала file users.csv и sed -i \"s/\\r$//\" users.csv: CRLF из ISO — самая частая причина."
   },
   {
    "title": "Проверить, что объекты появились в AD",
    "node": "BR-SRV",
    "code": "samba-tool user list | tail -20\nsamba-tool group list | tail -10"
   },
   {
    "title": "Получить билет и проверить вход через ADMC",
    "node": "HQ-CLI",
    "code": "kinit Administrator@{{REALM}}\nklist\nadmc\n# в ADMC: подлючиться к домену {{DOMAIN}}, найти импортированных пользователей\nid <логин_из_users.csv>",
    "manual": true
   }
  ],
  "checks": [
   {
    "node": "BR-SRV",
    "note": "атрибуты из csv перенесены",
    "code": "samba-tool user show <логин> | head -15"
   },
   {
    "node": "HQ-CLI",
    "note": "SSSD видит пользователя",
    "code": "getent passwd <логин>"
   },
   {
    "node": "HQ-CLI",
    "note": "вход под импортированной учётной записью",
    "code": "su - <логин> -c \"id\""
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
  "desc": "По доменным именам клиент должен попадать на нужные приложения: web.au-team.irpo → веб-приложение на HQ-SRV, docker.au-team.irpo → testapp в Docker на BR-SRV. В ALT конфиг nginx лежит в sites-available.d, и его нужно активировать символической ссылкой в sites-enabled.d. Типовые ошибки: Забытая символическая ссылка в sites-enabled.d — конфиг не применяется, nginx -t молчит, а сайт не открывается. И правка /etc/nginx/nginx.conf вместо sites-available.d/default.conf.",
  "blocks": [
   {
    "title": "Установить nginx",
    "node": "ISP",
    "code": "apt-get install -y nginx"
   },
   {
    "title": "Конфиг реверс-прокси",
    "node": "ISP",
    "code": "cat > /etc/nginx/sites-available.d/default.conf <<'EOF'\nserver {\n    listen 80;\n    server_name web.{{DOMAIN}};\n    location / {\n        proxy_pass http://{{HQ_RTR_WAN.ip}}:8080;\n        proxy_set_header Host $host;\n    }\n}\nserver {\n    listen 80;\n    server_name docker.{{DOMAIN}};\n    location / {\n        proxy_pass http://{{BR_RTR_WAN.ip}}:8080;\n        proxy_set_header Host $host;\n    }\n}\nEOF",
    "note": "В методе прокси смотрит на адреса роутеров, потому что до приложений ведут пробросы 8080 из пункта 2.8. Если обращение идёт напрямую к серверам — подставь {{HQ_SRV.ip}}:80 и {{BR_SRV.ip}}:8080."
   },
   {
    "title": "Активировать конфиг и запустить",
    "node": "ISP",
    "code": "ln -s /etc/nginx/sites-available.d/default.conf /etc/nginx/sites-enabled.d/\nnginx -t\nsystemctl enable --now nginx"
   },
   {
    "title": "Если DNS клиента — контроллер домена: записей web и docker в AD нет",
    "node": "HQ-CLI",
"code": "grep -q 'web.{{DOMAIN}}' /etc/hosts || echo '{{ISP_HQ.ip}}  web.{{DOMAIN}}' >> /etc/hosts\ngrep -q 'docker.{{DOMAIN}}' /etc/hosts || echo '{{ISP_HQ.ip}}  docker.{{DOMAIN}}' >> /etc/hosts",
     "note": "После ввода в домен DNS клиента = BR-SRV, а там может не быть A-записей web. и docker. Обе записи указывают на доступный HQ-CLI адрес ISP; nginx различает сайты по Host. Существующий /etc/hosts не перезаписывается."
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
  "desc": "Клиенту предлагают ввести данные: логин WEB, пароль из условия; хранилище учётных записей — файл /etc/nginx/.htpasswd. Утилита htpasswd в ALT приезжает в пакете apache2. Типовые ошибки: htpasswd без -c при первом запуске даёт пустой файл, а с -c при добавлении второго пользователя затирает первого. В методе auth_basic стоит внутри location, а не на уровне server — при проверке корня это поведенчески одно и то же, но конфиг должен совпадать с эталоном.",
  "blocks": [
   {
    "title": "Создать пользователя WEB",
    "node": "ISP",
    "code": "apt-get install -y apache2\nhtpasswd -c /etc/nginx/.htpasswd WEB\n# ввести пароль {{PASS}}\ncat /etc/nginx/.htpasswd",
    "manual": true
   },
   {
    "title": "Включить auth в конфиге",
    "node": "ISP",
    "code": "vim /etc/nginx/sites-available.d/default.conf\n# В location / сервера web.{{DOMAIN}} добавь:\n# auth_basic \"Authorized access\";\n# auth_basic_user_file /etc/nginx/.htpasswd;",
     "manual": true
   },
   {
    "title": "Применить",
    "node": "ISP",
    "code": "nginx -t && systemctl restart nginx"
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
    "code": "curl -s -u WEB:{{PASS}} -o /dev/null -w \"%{http_code}\\n\" http://web.{{DOMAIN}}/"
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
  "desc": "Требования: отечественные алгоритмы шифрования, сертификаты на 30 дней, доверие к сертификату ЦС на HQ-CLI, выдача сертификатов веб-серверам и перевод реверсивного прокси на https без предупреждений в браузере. В ALT это делается включением ГОСТ в OpenSSL, а на клиенте доверие добирается через КриптоПро CSP. Типовые ошибки: paramset:A у ЦС вместо TCB — сертификат ЦС не строится; CN=IP вместо имени — браузер ругается при доверенном ЦС; -days 365 вместо 30 — снимают критерий; забыли КриптоПро с галкой про корневые сертификаты — предупреждение в браузере остаётся; и не открыт 443 на ISP.",
  "blocks": [
   {
    "title": "Включить поддержку ГОСТ в ALT",
    "node": "HQ-SRV",
    "code": "control openssl-gost enabled\nopenssl version -a | grep -i gost"
   },
   {
    "title": "Ключ и сертификат самого ЦС",
    "node": "HQ-SRV",
    "code": "mkdir -p /etc/pki/gost && cd /etc/pki/gost\nopenssl genpkey -algorithm gost2012_256 -pkeyopt paramset:TCB -out ca.key\nopenssl req -new -x509 -md_gost12_256 -days 90 -key ca.key -out ca.crt\n# CN для ЦС: au-team Root CA\nopenssl x509 -in ca.crt -noout -subject -dates",
    "note": "Ключ ЦС — с параметром TCB, сертификат ЦС в методе выдаётся на 90 дней: требование «на 30 дней» относится к серверным сертификатам, их делаем именно на 30 (см. следующий шаг)."
   },
   {
    "title": "Сертификат для web.au-team.irpo",
    "node": "HQ-SRV",
    "code": "openssl genpkey -algorithm gost2012_256 -pkeyopt paramset:A -out web.{{DOMAIN}}.key\nopenssl req -new -md_gost12_256 -key web.{{DOMAIN}}.key -out web.{{DOMAIN}}.csr\n# CN должен быть ровно web.{{DOMAIN}}\nopenssl x509 -req -in web.{{DOMAIN}}.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out web.{{DOMAIN}}.crt -days 30\nopenssl x509 -in web.{{DOMAIN}}.crt -noout -dates -subject"
   },
   {
    "title": "Сертификат для docker.au-team.irpo",
    "node": "HQ-SRV",
    "code": "openssl genpkey -algorithm gost2012_256 -pkeyopt paramset:A -out docker.{{DOMAIN}}.key\nopenssl req -new -md_gost12_256 -key docker.{{DOMAIN}}.key -out docker.{{DOMAIN}}.csr\nopenssl x509 -req -in docker.{{DOMAIN}}.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out docker.{{DOMAIN}}.crt -days 30\nopenssl x509 -in docker.{{DOMAIN}}.crt -noout -dates -subject"
   },
   {
    "title": "Передать ключи и сертификаты на ISP",
    "node": "HQ-SRV",
    "code": "scp *.key *.crt root@{{ISP_HQ.ip}}:/etc/nginx/",
    "note": "Именно все *.key и *.crt в /etc/nginx — так сделано в методе, и конфиг ниже на эти пути и ссылается. Пароль root на ISP может быть запрещён: тогда scp по sshuser с последующим переносом, либо ssh-copy-id."
   },
   {
    "title": "Добавить https-секции в конфиг прокси",
    "node": "ISP",
    "code": "cat > /etc/nginx/sites-available.d/default.conf <<'EOF'\nserver {\n    listen 443 ssl;\n    server_name web.{{DOMAIN}};\n    ssl_certificate /etc/nginx/web.{{DOMAIN}}.crt;\n    ssl_certificate_key /etc/nginx/web.{{DOMAIN}}.key;\n    ssl_ciphers GOST2012-KUZNYECHIK-KUZNYECHIKOMAC;\n    ssl_protocols TLSv1.2;\n    ssl_prefer_server_ciphers on;\n    location / {\n        proxy_pass http://{{HQ_RTR_WAN.ip}}:8080;\n        auth_basic \"Authorized access\";\n        auth_basic_user_file /etc/nginx/.htpasswd;\n    }\n}\nserver {\n    listen 443 ssl;\n    server_name docker.{{DOMAIN}};\n    ssl_certificate /etc/nginx/docker.{{DOMAIN}}.crt;\n    ssl_certificate_key /etc/nginx/docker.{{DOMAIN}}.key;\n    ssl_ciphers GOST2012-KUZNYECHIK-KUZNYECHIKOMAC;\n    ssl_protocols TLSv1.2;\n    ssl_prefer_server_ciphers on;\n    location / {\n        proxy_pass http://{{BR_RTR_WAN.ip}}:8080;\n    }\n}\nEOF"
   },
   {
    "title": "Проверить и перечитать",
    "node": "ISP",
    "code": "nginx -t\nsystemctl reload nginx"
   },
   {
    "title": "Доверие к сертификату ЦС",
    "node": "HQ-CLI",
    "code": "scp root@{{HQ_SRV.ip}}:/etc/pki/gost/ca.crt /etc/pki/ca-trust/source/anchors/\nupdate-ca-trust",
    "note": "В методе на клиент дополнительно ставят КриптоПро CSP 5 в графической версии и при установке ставят галку «Копировать корневые сертификаты»: без этого Яндекс Браузер не видит ГОСТ-алгоритмы и ругается, даже когда ca.crt в доверенных."
   },
   {
    "title": "КриптоПро CSP 5 с графикой",
    "node": "HQ-CLI",
    "code": "cd /tmp\ntar xf linux-amd64.tar.gz 2>/dev/null || true\nbash linux-amd64/install_gui.sh\n# при установке включить «Копировать корневые сертификаты»\n# проверить: «Инструменты работы с криптографией» → «Сертификаты»",
    "note": "Если сертификат в списке не появился — скопируй ca.crt в каталог, доступный графическому пользователю (например /home/user), и добавь вручную."
   },
   {
    "title": "Открыть в Яндекс Браузере",
    "node": "HQ-CLI",
    "code": "https://web.{{DOMAIN}} и https://docker.{{DOMAIN}} — согласиться, что сервер использует алгоритмы ГОСТ",
    "note": "Проверка «без предупреждений» — это именно согласие браузера на ГОСТ-алгоритм и замок в адресной строке, а не только удачный curl."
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
    "note": "В выводе Кузнечик (GOST2012-KUZNYECHIK) и TLSv1.2",
    "code": "openssl s_client -connect web.{{DOMAIN}}:443 </dev/null | head -20"
   },
   {
    "node": "HQ-CLI",
    "note": "401 (auth_basic) — значит https работает",
    "code": "curl -sI https://web.{{DOMAIN}}/ | head -3"
   },
   {
    "node": "HQ-CLI",
    "note": "200",
    "code": "curl -sk -o /dev/null -w \"%{http_code}\\n\" https://docker.{{DOMAIN}}/"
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
  "desc": "atop должен непрерывно собирать состояние сервера — процессор, память, дисковые операции, сетевые подключения — с интервалом 7 минут. Интервал задаётся в конфигурации сервиса, а не параметром запуска, иначе после перезагрузки вернётся дефолт. Типовые ошибки: Запущенный вручную `atop 420` не считается настройкой. И пустой /var/log/atop означает, что сервис не стартовал — проверка делается по наличию файлов логов, а не по выводу atop в терминале.",
  "blocks": [
   {
    "title": "Установить и задать интервал",
    "node": "HQ-SRV",
    "code": "apt-get install -y atop\ncat > /etc/atop/atop.conf <<'EOF'\nINTERVAL=420\nLOGOPTS=\"-a\"\nEOF",
    "note": "7 минут = 420 секунд. В ALT atop ставится вместе с netatop — именно он даёт сетевые подключения; если модуль не загружен, добавь modprobe netatop и проверь lsmod."
   },
   {
    "title": "Сервис и модуль сети",
    "node": "HQ-SRV",
    "code": "systemctl enable --now atop\nlsmod | grep netatop || modprobe netatop\nls -l /var/log/atop/ | tail -5"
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
    "note": "история читается",
    "code": "atop -r /var/log/atop/atop_$(date +%Y%m%d) -M 2>/dev/null | head -5"
   },
   {
    "node": "HQ-SRV",
    "note": "версия atop",
    "code": "atop -v 2>/dev/null | head -2"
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
  "desc": "На HQ-SRV публикуется виртуальный PDF-принтер, на HQ-CLI он подключается и назначается принтером по умолчанию. В ALT пакет ставится вместе с cups-pdf, а сам принтер появляется как Cups-PDF — имя важно, на него ссылается URI у клиента. Типовые ошибки: Обращение к /printers/PDF вместо реального имени Cups-PDF — 404 и пустая очередь. Не выполнена lpadmin -d — принтер подключён, но не по умолчанию, а это отдельный критерий. И не принято исключение для самоподписанного сертификата cups:631 в браузере.",
  "blocks": [
   {
    "title": "Установить",
    "node": "HQ-SRV",
    "code": "apt-get update && apt-get install -y cups cups-pdf"
   },
   {
    "title": "Открыть удалённое управление",
    "node": "HQ-SRV",
    "code": "cat > /etc/cups/cupsd.conf <<'EOF'\n<Location />\n  Order allow,deny\n  Allow all\n</Location>\n\n<Location /admin>\n  AuthType Default\n  Require user @SYSTEM\n  Allow all\n</Location>\n\n<Location /admin/conf>\n  AuthType Default\n  Require user @SYSTEM\n  Allow all\n</Location>\nEOF",
    "note": "Именно Allow all во всех трёх секциях — так в методичке: это даёт управление CUPS удалённо под учётной записью root на HQ-SRV. Если по заданию нужен доступ только из сетей HQ — заменяй Allow all на Allow from {{HQ_RTR_V100.net}}/{{HQ_RTR_V100.pfx}} и {{HQ_RTR_V200.net}}/{{HQ_RTR_V200.pfx}}."
   },
   {
    "title": "Запуск",
    "node": "HQ-SRV",
    "code": "systemctl enable --now cups\nlpstat -p -d"
   },
   {
    "title": "Подключить принтер по URI",
    "node": "HQ-CLI",
    "code": "apt-get install -y cups cups-client\nlpadmin -p HQ-PDF -v ipp://hq-srv.{{DOMAIN}}:631/printers/Cups-PDF -m everywhere -E\nlpadmin -d HQ-PDF\nlpstat -p -d",
    "note": "Второй способ из методички — графически: в браузере https://hq-srv:631/admin/ (принять самоподписанный сертификат), вкладка управления принтерами, убедиться, что Cups-PDF опубликован и в статусе ожидания, и добавить принтер там."
   },
   {
    "title": "Пробная печать",
    "node": "HQ-CLI",
    "code": "echo \"тест\" | lp -d HQ-PDF"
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
    "note": "PDF появился после теста с клиента",
    "code": "ls /var/spool/cups-pdf/"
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
  "desc": "Плейбук собирает имя компьютера и IP-адрес, лежит в /etc/ansible, отчёты пишет в поддиректорию PC-INFO в формате .yml, имя файла — имя инвентаризированного компьютера. Заготовку берут из Additional.iso из директории playbook. Типовые ошибки: Файлы отчётов называют с доменом (hq-srv.au-team.irpo.yml): ansible_hostname даёт короткое имя — именно оно и требуется. PC-INFO без mkdir не создаётся, playbook падает в конце, когда всё уже собрано. И если в инвентаре машины заданы FQDN, а в hosts написаны hq-srv,hq-cli — плейбук не находит узлы.",
  "blocks": [
   {
    "title": "Взять заготовку из ISO",
    "node": "BR-SRV",
    "code": "mount /dev/sr0 /mnt 2>/dev/null\nls /mnt/playbook/\ncp /mnt/playbook/*.yml /etc/ansible/ 2>/dev/null\nls -l /etc/ansible/*.yml"
   },
   {
    "title": "Плейбук get_hostname_address.yml",
    "node": "BR-SRV",
    "code": "cat > /etc/ansible/get_hostname_address.yml <<'EOF'\n- name: Get_hostname\n  hosts: hq-srv,hq-cli\n  tasks:\n    - name: Save hostname ip\n      copy:\n        dest: /etc/ansible/PC-INFO/{{ '{{' }} ansible_hostname {{ '}}' }}.yml\n        content: |\n          Hostname: {{ '{{' }} ansible_hostname {{ '}}' }}\n          IP_Address: {{ '{{' }} ansible_default_ipv4.address {{ '}}' }}\n        delegate_to: localhost\nEOF",
    "note": "Имя файла и содержимое — как в методичке: get_hostname_address.yml, поля Hostname и IP_Address. В hosts перечислены ровно две машины задания."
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
    "code": "cat /etc/ansible/PC-INFO/hq-srv.yml"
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
  "desc": "Три числа: порт SSH, 3 неудачные авторизации, бан на 1 минуту. В ALT дополнительно ставят iptables как блокировщик и настраивают передачу логов sshd в rsyslog, иначе фильтр не видит попытки. Типовые ошибки: Порт 22 вместо {{SSH_PORT}} — не срабатывает никогда. Логи sshd идут в /var/log/secure, а logpath указывает на пустой auth.log — jail активен и банит ноль адресов. Разбан: fail2ban-client unban all или fail2ban-client unban <IP>.",
  "blocks": [
   {
    "title": "Пакеты",
    "node": "HQ-SRV",
    "code": "apt-get install -y fail2ban iptables"
   },
   {
    "title": "Перевод sshd-логов в rsyslog",
    "node": "HQ-SRV",
"code": "cp -a /etc/openssh/sshd_config /etc/openssh/sshd_config.bak\nsed -i -E 's/^[#[:space:]]*SyslogFacility[[:space:]]+.*/SyslogFacility AUTHPRIV/' /etc/openssh/sshd_config\nsed -i -E 's/^[#[:space:]]*LogLevel[[:space:]]+.*/LogLevel INFO/' /etc/openssh/sshd_config\ngrep -q '^SyslogFacility ' /etc/openssh/sshd_config || echo 'SyslogFacility AUTHPRIV' >> /etc/openssh/sshd_config\ngrep -q '^LogLevel ' /etc/openssh/sshd_config || echo 'LogLevel INFO' >> /etc/openssh/sshd_config\nsshd -t",
     "note": "В ALT реальный путь /etc/openssh/sshd_config. Меняем только два параметра: полная перезапись файла удалила бы Port {{SSH_PORT}}, пользователей и другие обязательные настройки."
   },
   {
    "title": "Секция authpriv в rsyslog",
    "node": "HQ-SRV",
    "code": "mkdir -p /etc/rsyslog.d\ncat > /etc/rsyslog.d/10-authpriv.conf <<'EOF'\nauthpriv.* /var/log/auth.log\nEOF\nrsyslogd -N1",
     "note": "Правило добавляется отдельным drop-in, без перезаписи основного /etc/rsyslog.conf."
   },
   {
    "title": "Jail",
    "node": "HQ-SRV",
"code": "mkdir -p /etc/fail2ban/jail.d\ncat > /etc/fail2ban/jail.d/sshd.local <<'EOF'\n[sshd]\nenabled = true\nport = {{SSH_PORT}}\nlogpath = /var/log/auth.log\nbackend = %(sshd_backend)s\nmaxretry = 3\nbantime = 1m\nEOF",
     "note": "Отдельный sshd.local не затирает поставляемый jail.conf. Куда реально пишет sshd, проверь заранее: ls -l /var/log/auth.log /var/log/secure — и укажи существующий файл в logpath."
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
    "code": "три раза ввести неверный пароль: ssh -p {{SSH_PORT}} wrong@{{HQ_SRV.ip}}"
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
  "title": "Резервное копирование директории HQ-SRV (Кибер Бэкап 18)",
  "nodes": [
   "HQ-SRV",
   "HQ-CLI"
  ],
  "desc": "На HQ-SRV разворачивают Кибер Бэкап 18 (или аналог по функционалу) с защитой от шифровальщиков: подразделение irpo, администратор irpoadmin, на HQ-CLI агент с функциями узла хранилища и директория /backup как устройство хранения, план на /etc со всеми поддиректориями и фактический запуск копирования. Установщик требует свежее ядро и заголовки той же версии — это обязательно делают первым. Типовые ошибки: Ставят установщик без update-kernel и заголовков ядра — агенты не собираются, ошибка вылезает позже при подключении узла. Перепутали sr0 и sr1: монтируется Additional.iso вместо установщика. План создали, копирование не запустили — «выполните резервное копирование» это отдельный критерий.",
  "blocks": [
   {
    "title": "Подготовка ядра (делается первым и с перезагрузкой)",
    "node": "HQ-SRV",
    "code": "uname -r\nupdate-kernel && reboot\n# после перезагрузки:\napt-get update\napt-get install -y kernel-source-6.12 kernel-headers-modules-6.12 gcc make",
    "note": "Версия исходников и заголовков должна совпадать с версией ядра: в методичке newest было 6.12.55-6.12-alt1, поэтому ставили 6.12. Посмотри uname -r и подставь свою ветку. Если пакета update-kernel нет (актуально для ALT StarterKit) — сначала apt-get install -y update-kernel.",
    "danger": true
   },
   {
    "title": "Установка сервера управления",
    "node": "HQ-SRV",
    "code": "mount /dev/sr1 /mnt\nls /mnt/\nbash /mnt/CyberBackup_18_64-bit.x86_64",
    "note": "В примере установщик Кибер Бэкап 18 — это /dev/sr1, а Additional.iso остаётся на /dev/sr0. В шагах установщика на HQ-SRV ставят компоненты: Management Server, Agent for Linux, Agent for MySQL/MariaDB."
   },
   {
    "title": "Установка агента и узла хранилища",
    "node": "HQ-CLI",
    "code": "mount /dev/sr0 /mnt\nls /mnt/\nbash /mnt/CyberBackup_18_64-bit.x86_64\nmkdir /backup",
    "note": "На HQ-CLI в установщике выбирают компоненты Agent for Linux и Storage Node. Директорию /backup создают заранее и в консоли управления указывают её как устройство хранения."
   },
   {
    "title": "Первичная настройка в веб-интерфейсе",
    "node": "HQ-SRV",
    "code": "http://hq-srv.{{DOMAIN}}:9877",
    "note": "Войти как root с паролем {{PASS}} (локальный root HQ-SRV) → Настройки → Учётные записи → создать подразделение irpo → создать учётную запись irpoadmin с привилегиями администратора и паролем {{PASS}}. Затем Инфраструктура → добавить узел хранения: HQ-CLI, путь /backup."
   },
   {
    "title": "План и выполнение копирования",
    "node": "HQ-SRV",
    "code": "создать план → Выполнить сейчас",
    "note": "План: Объект — Файлы и папки → /etc и все поддиректории; место хранения — узел HQ-CLI (/backup). Обязательно запустить копирование и дождаться Completed: по КИМ 2027 требуется план только на /etc, план на базу webdb был в редакции 2026 (там же создавали /backup_db на HQ-SRV)."
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "сервер управления слушает",
    "code": "ss -tlnp | grep 9877"
   },
   {
    "node": "HQ-SRV",
    "note": "службы продукта активны",
    "code": "systemctl list-units | grep -i cyber"
   },
   {
    "node": "HQ-CLI",
    "note": "появились данные задания",
    "code": "ls -l /backup"
   },
   {
    "node": "HQ-SRV",
    "note": "Completed по плану на /etc",
    "code": "в веб-интерфейсе: Активности"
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
  "desc": "Финальный прогон с клиента: импортированные пользователи, https на ГОСТ без предупреждений, веб-аутентификация, принтер по умолчанию, atop, fail2ban и наличие копии.",
  "blocks": [
   {
    "title": "Сквозные проверки",
    "node": "HQ-CLI",
    "code": "id <логин_из_users.csv>\nopenssl s_client -connect web.{{DOMAIN}}:443 </dev/null | head -20\ncurl -su WEB:{{PASS}} -k -o /dev/null -w \"%{http_code}\\n\" https://web.{{DOMAIN}}/\ncurl -sI http://docker.{{DOMAIN}}/ | head -3\nlpstat -d",
    "manual": true
   },
   {
    "title": "Состояние служб",
    "node": "HQ-SRV",
    "code": "systemctl status atop fail2ban cups named --no-pager | grep Active\ngrep -i interval /etc/atop/atop.conf\nfail2ban-client status sshd"
   },
   {
    "title": "BR-сторона",
    "node": "BR-SRV",
    "code": "ls -l /etc/ansible/PC-INFO/\ncat /etc/ansible/PC-INFO/hq-cli.yml\ndocker compose ps\nsamba-tool user list | tail -10"
   }
  ],
  "checks": [
    {
     "node": "HQ-CLI",
     "note": "финальные проверки на клиенте",
     "code": "curl -sI https://web.{{DOMAIN}}/\nlpstat -p -d"
    },
    {
     "node": "HQ-SRV",
     "note": "fail2ban проверяется там, где установлен",
     "code": "fail2ban-client status sshd"
    }
   ]
 }
];
