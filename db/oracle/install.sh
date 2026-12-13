# Se ejecuta una sola vez, al crear la base.
sqlplus -s /nolog <<SQL
WHENEVER SQLERROR EXIT FAILURE
CONNECT $APP_USER/"$APP_USER_PASSWORD"@//localhost/FREEPDB1
@/opt/gas-oracle/01-schema.sql
@/opt/gas-oracle/02-sync.sql
SQL
