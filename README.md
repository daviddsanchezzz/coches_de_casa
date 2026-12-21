# Coches de casa

Web para saber si el garaje está ocupado, dónde está aparcado el coche de la calle y quién lo aparcó. Next.js + Supabase + mapa de OpenStreetMap. Coste: 0 €.

## Puesta en marcha

1. **Supabase:** ejecuta `supabase.sql` y crea el primer administrador (la última sentencia, descomentada, con un token largo y aleatorio).
2. **Variables de entorno** en Vercel (según `.env.example`): `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`.
3. **Despliega en Vercel** (importa el repo).
4. Abre `https://TU-DOMINIO/?t=TU_TOKEN`: queda guardado en ese móvil (~400 días). Aparece un engranaje con los **Ajustes**.

## Ajustes (solo administradores)

- **Coches:** añadir, renombrar, borrar y copiar el enlace de cada pegatina.
- **Familia y acceso:** añadir personas, copiar su enlace personal, regenerarlo (el viejo deja de funcionar), hacer administrador o quitar el acceso.
- **Garaje:** colócate en la puerta, pulsa «Usar mi ubicación actual» y ajusta el radio.

## Pegatinas NFC

Graba en cada pegatina el enlace que da Ajustes para ese coche (`https://TU-DOMINIO/aparcar?coche=ID`). No lleva ninguna clave: quién eres lo sabe el móvil por tu enlace personal.

## Cómo funciona

- Al acercar el móvil a la pegatina se abre `/aparcar`, que pide la ubicación y la guarda a nombre de quien la acerca.
- Si cae dentro del radio del garaje, el garaje queda ocupado por ese coche; si no, queda en la calle con su dirección y el mapa.
- Si el GPS no funciona dentro del garaje, pregunta «¿En el garaje o en la calle?».
- «Lo he cogido» marca el coche en marcha y libera el garaje. Si otro coche entra al garaje, el anterior se marca solo como fuera.

## Seguridad

Sin enlace personal válido, la API devuelve 401. El enlace se guarda en una cookie de servidor (HttpOnly). No hay contraseñas. Quitar a una persona o regenerar su enlace anula su acceso al instante.
