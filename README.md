# Project Minecraft

Projeto web focado no menu principal, criação e save de mundos, sandbox, multiplayer, avatar e configurações do jogo.

## Executar

```bash
npm ci
npm run dev
```

`npm run dev` inicia o Vite e também o servidor multiplayer local na porta `8787`. Abra a URL exibida pelo Vite. O projeto usa `three` para renderização 3D.

Para iniciar apenas o cliente:

```bash
npm run dev:client
```

Para iniciar apenas o serviço multiplayer:

```bash
npm run multiplayer
```

## Sandbox e saves

- `SANDBOX` abre a seleção `SINGLEPLAYER` / `MULTIPLAYER`.
- Cada mundo criado recebe um ID próprio e fica listado na tela de saves.
- O save persiste nome, seed, modo, posição do jogador, horário/clima e alterações de blocos por chunk.
- Saves antigos baseados em `projectMinecraft.worldConfig` são migrados uma vez para a nova lista.

## Multiplayer

- O host cria uma sala temporária no formato `XXX-XXX`.
- Jogadores entram diretamente com o código ou pela lista LAN.
- A sala usa host autoritativo para alterações de blocos.
- Se o host sair, o jogador mais antigo da sessão assume automaticamente.
- O host controla PvP, kick e ban da sessão.
- `Enter` abre o chat e `Tab` mostra jogadores, host e ping.
- Comandos iniciais: `/players`, `/kick <nome>`, `/ban <nome>` e `/pvp on|off`.
- `kick` impede a volta por 5 minutos; `ban` dura enquanto a sala existir.
- O código da sala e o botão para copiá-lo ficam no menu de pausa.

O serviço da porta `8787` funciona como diretório e relay autoritativo. Em LAN, os outros dispositivos precisam conseguir acessar tanto a porta do Vite quanto a `8787`. Para implantação na internet, exponha o serviço multiplayer por WebSocket; opcionalmente configure `projectMinecraft.multiplayerServerUrl` no `localStorage` com o endereço `ws://` ou `wss://` do relay.

## Controles principais

- `WASD`: movimento.
- `Mouse`: câmera.
- `←` / `→`: rotação horizontal da câmera.
- `Espaço`: pular.
- Criativo: dois toques rápidos em `Espaço` ativam ou desativam o voo.
- `Shift`: agachar; durante o voo, descer.
- `Ctrl` ou duplo `W`: correr.
- `F5`: alternar perspectiva.
- `E`: inventário.
- `Enter`: chat multiplayer.
- `Tab`: lista de jogadores multiplayer.

## Estrutura

- `menu/`: hub, navegação e avatar.
- `sandbox/`: seleção Singleplayer/Multiplayer, saves, código de sala e descoberta LAN.
- `create_world/`: criação e configuração de mundo.
- `game/`: sandbox organizado por domínio (`audio`, `blocks`, `core`, `items`, `multiplayer`, `player`, `ui`, `world`).
- `server/`: serviço WebSocket/HTTP multiplayer e inicializador de desenvolvimento.
- `ui/`: componentes compartilhados de interface e carregamento.
- `assets/`, `textures/`, `sounds/`, `audio/`: recursos utilizados pelo jogo.
- `scripts/`: utilitários de geração.

`node_modules` não faz parte do código-fonte distribuído; use `npm ci` para instalar as dependências corretas da plataforma.
