# Adaptor OCI opțional pentru producție

[Contractul gateway-ului](PIPELINE.md) poate fi implementat pe o gazdă Linux dedicată prin [provider-oci.mjs](../ops/provider-oci.mjs). Adaptorul este dezactivat implicit. Nu există infrastructură sau acreditări preconfigurate. Exemplul folosește un singur container Docker rootless, cu o întrerupere scurtă la comutare. Nu promite disponibilitate continuă sau o durată de revenire garantată.

## Instalare după alegerea furnizorului

1. Instalați Node 24, Docker rootless și CLI-ul `/usr/bin/docker` pe gazda de producție. Folosiți un cont tehnic dedicat fără drepturi de root, cu daemon persistent și socket `/run/user/<uid>/docker.sock`. Acest daemon este rezervat exclusiv serviciului de producție. Nu acordați acces la socket proceselor de propunere sau previzualizare.
2. Instalați sursele verificate `ops/provider-oci.mjs`, `ops/policy.mjs` și `ops/service.mjs` într-un director protejat la scriere. Numai pentru instanța **deploy** a gateway-ului setați `PROVIDER_COMMAND` la calea absolută a adaptorului. Nu îl expuneți ca API public. Gateway-ul verifică identitatea și dreptul de publicare. Fluxul Release verifică aprobările și istoricul versiunii la revenire.
3. Pregătiți `/run/magnum-oci` la fiecare pornire. Contul tehnic trebuie să poată crea acolo exclusiv blocarea operației. Creați `/etc/magnum-oci/production` în afara depozitului, cu directoare protejate și următoarele trei fișiere individuale, fără legături, lizibile de contul tehnic, cu mod 0400 sau 0600. Păstrați configurația și secretele sub controlul operatorului.

| Fișier | Conținut |
|---|---|
| `provider.json` | Destinația fixă din exemplul inactiv de mai jos |
| `docker/config.json` | Autentificare separată, numai pentru citirea imaginilor din registrul aprobat |
| `runtime.env` | Configurația privată a serviciului web din [.env.example](../.env.example), în format Docker env-file. Excludeți drepturile de export, întreținere, backup și publicare |

```json
{
  "enabled": false,
  "repository": "example/magnum-website-dev",
  "registry": "registry.example.invalid/robotics",
  "url": "https://site.example.invalid",
  "port": 4321
}
```

Înlocuiți valorile cu cele aprobate și activați numai după verificarea gazdei. Adaptorul impune `SITE_MODE=production`, URL-ul, SHA-ul, portul intern 4321 și portul local configurat. Asigurați accesul contului neprivilegiat din container la certificatele CA necesare. Exemplul nu montează directoare ale gazdei. Dacă sunt necesare autorități private, configurați-le în imaginea aprobată sau adaptați instalarea printr-o revizie tehnică. Limitați accesul la Docker deoarece administratorul daemonului poate citi variabilele containerului.

## Responsabilitățile operatorului

- Configurați DNS, adresa canonică, redirecționările HTTP și www, CDN, filtrarea de trafic și reînnoirea certificatelor. Proxy-ul local servește HTTPS pe `127.0.0.1:443`, cu un certificat valid pentru numele public, recunoscut de Node. Direcționați acest nume exclusiv la portul local din configurație. Păstrați Host și Origin. Configurați IP-ul real al proxy-ului și al vizitatorului conform infrastructurii.
- Nu cache-uiți `/healthz` sau `/api/*`. Dacă serviciul este oprit, afișați o pagină de mentenanță fără răspuns de sănătate pozitiv. Verificarea locală folosește TLS, SNI și numele public direct pe loopback. CI verifică separat adresa externă.
- Păstrați imaginile istorice după digest și accesul la registru. Verificați accesul la baza de date și SMTP, compatibilitatea schemei cu versiunea țintă și [procedurile de recuperare](RECOVERY.md). Asigurați o singură instanță de comandă pentru gazdă.
- **Preview** necesită alt furnizor sau o gazdă izolată, alt cont, alte acreditări și fluxul de verificare a artefactului din [PIPELINE.md](PIPELINE.md). Acest adaptor refuză explicit preview. Nu instalați cod provenit dintr-un PR în mediul de producție.

## Probe și intervenție

`node --test tests/ops-provider.test.mjs` verifică tranzițiile cu dubluri locale, fără Docker și fără rețea. Înainte de activare, reproduceți pe o gazdă de test autorizată două lansări, o revenire, o eroare TLS, o retragere corectă și refuzul retragerii altei versiuni. Verificați timpii reali, digestul, SHA-ul și păstrarea unei cereri fictive.

La `deploy` sau `rollback` adaptorul verifică digestul și eticheta de revizie, pregătește noul container, îl oprește pe cel vechi și verifică noua versiune prin HTTPS. Păstrează containerul anterior până la succes și încearcă să îl repornească la eșec. O reluare pentru aceeași versiune sănătoasă evită comutarea. La `withdraw` se elimină doar versiunea activă corespunzătoare acelui SHA și digest. Un serviciu deja absent rămâne inactiv.

La întreruperea procesului, expirarea celor 40 de secunde, eroarea de curățare sau detectarea mai multor containere, opriți lansările. Comparați starea daemonului, etichetele de rulare, răspunsul TLS, traficul și istoricul prod. Reconciliați starea înainte de a elimina manual blocarea `/run/magnum-oci/production.lock`. Nu eliminați blocarea unei operații încă active. Nu folosiți revenirea pentru a rescrie baza de date.
