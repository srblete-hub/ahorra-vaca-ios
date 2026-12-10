# Ahorra, vaca — iPhone

App de iPhone de [Ahorra, vaca](https://github.com/srblete-hub/ahorra-vaca), al día con el commit e44e4e2 de Android (estilo Origin, la vaca, Tu plan, Tu futuro).
Es la misma app hecha con React y empaquetada con Capacitor. Cada subida a `main` compila en un Mac de GitHub un
**.ipa sin firmar** y lo publica en **Releases**.

## Instalarla (gratis, con Sideloadly)
1. Descarga **AhorraVaca.ipa** de la última Release: https://github.com/srblete-hub/ahorra-vaca-ios/releases/latest
2. En el ordenador instala **Sideloadly** (https://sideloadly.io). En Windows, además, iTunes e iCloud descargados de la web de Apple (no los de la Microsoft Store).
3. Conecta el iPhone por cable, arrastra el .ipa a Sideloadly, pon tu Apple ID y pulsa **Start**.
4. En el iPhone: Ajustes → General → VPN y gestión de dispositivos → tu Apple ID → **Confiar**.
5. iOS 16 o superior: Ajustes → Privacidad y seguridad → **Modo de desarrollador** → activar (pide reiniciar).

Con un Apple ID gratis la app **caduca a los 7 días**: vuelve a pulsar Start en Sideloadly sin borrar la app (así no pierdes los datos).
Máximo 3 apps así por Apple ID.

## Tus datos
Se guardan solo en tu iPhone, en un archivo de la app (entra en la copia de iCloud del móvil). Para actualizar,
reinstala el .ipa nuevo encima con el mismo Apple ID y **sin borrar la app** ni cambiar el bundle ID en Sideloadly:
los datos se mantienen. Borrar la app sí los borra; haz antes Ajustes → Copia de seguridad → Exportar.

## Apuntar pagos con Apple Pay
iPhone no deja a las apps leer notificaciones. En la app: Ajustes → iPhone → **Apuntar pagos con Apple Pay** explica cómo crear la
automatización de Atajos que abre `ahorravaca://gasto?importe=…&comercio=…&tarjeta=…` en cada pago con Wallet.

## Desarrollo
```
npm install
npm run dev
npm test
npm run build
```
