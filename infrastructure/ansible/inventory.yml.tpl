all:
  children:
    prod_origins:
      hosts:
        primary:
          ansible_host: op://Miracle Parade/Server/ip
      vars:
        mp_dir: /var/www/miracleparade
        prod_compose_file: docker-compose.prod.yml
