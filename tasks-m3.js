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
    "code": "cd /root\nbash /root/import.sh"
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
    "note": "пункт 3.1",
    "code": "bash /root/import.sh\nsamba-tool user list"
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
    "code": "vim /etc/nginx/sites-available.d/default.conf"
   },
   {
    "title": "Активировать конфиг и запустить",
    "node": "ISP",
    "code": "ln -s /etc/nginx/sites-available.d/default.conf /etc/nginx/sites-enabled.d/\nnginx -t\nsystemctl enable --now nginx"
   },
   {
    "title": "Если DNS клиента — контроллер домена: записей web и docker в AD нет",
    "node": "HQ-CLI",
    "code": "vim /etc/hosts"
   }
  ],
  "checks": [
   {
    "node": "ISP",
    "note": "пункт 3.2",
    "code": "nginx -t\ncurl -sI http://web.{{DOMAIN}}/\ncurl -sI http://docker.{{DOMAIN}}/"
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
    "code": "vim /etc/nginx/sites-available.d/default.conf"
   },
   {
    "title": "Применить",
    "node": "ISP",
    "code": "nginx -t && systemctl restart nginx"
   }
  ],
  "checks": [
   {
    "node": "ISP",
    "note": "пункт 3.3",
    "code": "cat /etc/nginx/.htpasswd\ncurl -sI http://web.{{DOMAIN}}/"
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
    "code": "mkdir -p /etc/pki/gost && cd /etc/pki/gost\nopenssl genpkey -algorithm gost2012_256 -pkeyopt paramset:TCB -out ca.key\nopenssl req -new -x509 -md_gost12_256 -days 90 -key ca.key -out ca.crt\n# CN для ЦС: au-team Root CA\nopenssl x509 -in ca.crt -noout -subject -dates"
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
    "code": "scp *.key *.crt root@{{ISP_HQ.ip}}:/etc/nginx/"
   },
   {
    "title": "Добавить https-секции в конфиг прокси",
    "node": "ISP",
    "code": "vim /etc/nginx/sites-available.d/default.conf"
   },
   {
    "title": "Проверить и перечитать",
    "node": "ISP",
    "code": "nginx -t\nsystemctl reload nginx"
   },
   {
    "title": "Доверие к сертификату ЦС",
    "node": "HQ-CLI",
    "code": "scp root@{{HQ_SRV.ip}}:/etc/pki/gost/ca.crt /etc/pki/ca-trust/source/anchors/\nupdate-ca-trust"
   },
   {
    "title": "КриптоПро CSP 5 с графикой",
    "node": "HQ-CLI",
    "code": "cd /tmp\ntar xf linux-amd64.tar.gz 2>/dev/null || true\nbash linux-amd64/install_gui.sh\n# при установке включить «Копировать корневые сертификаты»\n# проверить: «Инструменты работы с криптографией» → «Сертификаты»"
   },
   {
    "title": "Открыть в Яндекс Браузере",
    "node": "HQ-CLI",
    "code": "https://web.{{DOMAIN}} и https://docker.{{DOMAIN}} — согласиться, что сервер использует алгоритмы ГОСТ"
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "пункт 3.4 — ЦС и сертификаты",
    "code": "openssl x509 -in /etc/pki/gost/ca.crt -noout -subject -dates\nopenssl x509 -in /etc/pki/gost/web.{{DOMAIN}}.crt -noout -dates -subject"
   },
   {
    "node": "HQ-SRV",
    "note": "браузер",
    "code": "https://web.{{DOMAIN}} — скриншот замка и свойств ГОСТ-сертификата"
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
    "code": "apt-get install -y atop\nvim /etc/atop/atop.conf"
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
    "note": "пункт 3.5",
    "code": "systemctl status atop --no-pager\ngrep -i interval /etc/atop/atop.conf"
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
    "code": "vim /etc/cups/cupsd.conf"
   },
   {
    "title": "Запуск",
    "node": "HQ-SRV",
    "code": "systemctl enable --now cups\nlpstat -p -d"
   },
   {
    "title": "Подключить принтер по URI",
    "node": "HQ-CLI",
    "code": "apt-get install -y cups cups-client\nlpadmin -p HQ-PDF -v ipp://hq-srv.{{DOMAIN}}:631/printers/Cups-PDF -m everywhere -E\nlpadmin -d HQ-PDF\nlpstat -p -d"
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
    "note": "пункт 3.6",
    "code": "lpstat -p -d"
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
    "code": "vim /etc/ansible/get_hostname_address.yml"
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
    "note": "пункт 3.7",
    "code": "ansible-playbook get_hostname_address.yml\nls -l /etc/ansible/PC-INFO/\ncat /etc/ansible/PC-INFO/hq-cli.yml"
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
    "code": "vim /etc/openssh/sshd_config"
   },
   {
    "title": "Секция authpriv в rsyslog",
    "node": "HQ-SRV",
    "code": "vim /etc/rsyslog.conf"
   },
   {
    "title": "Jail",
    "node": "HQ-SRV",
    "code": "vim /etc/fail2ban/jail.conf"
   },
   {
    "title": "Запуск",
    "node": "HQ-SRV",
    "code": "systemctl restart rsyslog\nsystemctl restart sshd\nsystemctl enable --now fail2ban\nfail2ban-client status sshd",
    "danger": true
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "пункт 3.8",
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
    "danger": true
   },
   {
    "title": "Установка сервера управления",
    "node": "HQ-SRV",
    "code": "mount /dev/sr1 /mnt\nls /mnt/\nbash /mnt/CyberBackup_18_64-bit.x86_64"
   },
   {
    "title": "Установка агента и узла хранилища",
    "node": "HQ-CLI",
    "code": "mount /dev/sr0 /mnt\nls /mnt/\nbash /mnt/CyberBackup_18_64-bit.x86_64\nmkdir /backup"
   },
   {
    "title": "Первичная настройка в веб-интерфейсе",
    "node": "HQ-SRV",
    "code": "http://hq-srv.{{DOMAIN}}:9877"
   },
   {
    "title": "План и выполнение копирования",
    "node": "HQ-SRV",
    "code": "создать план → Выполнить сейчас"
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "пункт 3.9",
    "code": "ls -l /backup"
   },
   {
    "node": "HQ-SRV",
    "note": "веб-интерфейс",
    "code": "скриншот плана и активности со статусом Completed"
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
    "note": "финал задания 3",
    "code": "curl -sI https://web.{{DOMAIN}}/\nfail2ban-client status sshd\nlpstat -p -d"
   }
  ]
 }
];
