# Coches de casa

Web para saber si el garaje está ocupado y dónde está aparcado el coche de la calle. Next.js + Supabase + mapa de OpenStreetMap. Coste: 0 €.

## Puesta en marcha (15 min)

1. **Supabase:** crea un proyecto (o usa uno existente) y ejecuta `supabase.sql` en el SQL Editor.
2. **Coches:** edita `lib/config.ts` con los nombres e ids de vuestros coches.
3. **Variables de entorno** (en Vercel, o en `.env.local` para probar), según `.env.example`:
   - `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (Project Settings > API).
   - `FAMILY_KEY`: un texto largo y aleatorio. Es la "contraseña" de la familia.
   - `GARAGE_LAT`, `GARAGE_LNG`: coordenadas de vuestro garaje (en Google Maps, clic largo sobre él y copia las coordenadas). `GARAGE_RADIUS_M`: 35 por defecto.
4. **Despliega en Vercel** (importa el repo o ejecuta `npx vercel`).
5. **Graba las pegatinas NFC** con la app NFC Tools (Escribir > Añadir registro > URL):
   - Coche 1: `https://TU-DOMINIO/aparcar?coche=seat&k=TU_FAMILY_KEY`
   - Coche 2: `https://TU-DOMINIO/aparcar?coche=ford&k=TU_FAMILY_KEY`
6. **Cada miembro de la familia** abre una vez `https://TU-DOMINIO/?k=TU_FAMILY_KEY` y lo añade a la pantalla de inicio. La clave queda guardada en ese móvil.

## Cómo funciona

- Al acercar el móvil a la pegatina se abre `/aparcar`, que pide la ubicación y la guarda.
- Si la ubicación cae dentro del radio del garaje, marca el garaje como ocupado por ese coche. Si no, lo marca en la calle, con su dirección y el mapa.
- Si el GPS no funciona dentro del garaje, la página pregunta "¿En el garaje o en la calle?" con dos botones.
- «Lo he cogido» marca el coche como en marcha y libera el garaje. Si otro coche entra al garaje, el anterior se marca solo como fuera.
- La página principal se actualiza cada 20 s.

## Notas

- Seguridad: sin la clave de la familia, las rutas `/api` devuelven 401. No hay cuentas de usuario.
- El icono de la pantalla de inicio en iPhone puede salir como una captura de la web, porque iOS pide un PNG. Se puede añadir `app/apple-icon.png` si lo quieres.
