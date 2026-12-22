Innovation Campus project

# Marvel Game

A web-based card game featuring Marvel characters and turn-based online battles. Build your hand, spend gold, and choose between attack, defense, and healing strategies

## Features

- Account registration, login, and password recovery.
- Quick matchmaking and private lobbies with invite codes and configurable match settings.
- Three card types — attack, defense, and healing — with individual costs, rarities, and stats.
- Real-time turn-based battles powered by Socket.IO, with health, gold, turn timers, and match history.
- Player profiles with stats and battle history, avatar uploads, and account settings.
- Audio and interface theme settings.
- Game rules and a card catalog on the `INFO` page.

## Screenshots

### Login

![Login screen](docs/screenshots/login.png)

### Registration

![Registration screen](docs/screenshots/registration.png)

### Lobby

![Game lobby](docs/screenshots/lobby.png)

### Game Rules

![Game rules and card catalog](docs/screenshots/game-rules.png)

### Versus Screen

![Versus screen](docs/screenshots/versus-screen.png)

### Battle

![Battle in progress](docs/screenshots/battle-screen.png)

### Victory

![Victory screen](docs/screenshots/victory-screen.png)

## Tech Stack

- Node.js
- Express
- Socket.IO
- MySQL
- HTML, CSS, and JavaScript

## Project Structure

```text
.
├── auth/
│   ├── controllers/       # Login, registration, and profile controllers
│   ├── models/            # Account models
│   └── views/             # Application HTML pages
├── client/
│   ├── js/                # Game logic and client interface
│   ├── models/            # Card models
│   └── gameConfig.json    # Game mode settings
├── public/
│   ├── cards/             # Card images
│   ├── audio/             # Music and sound effects
│   ├── avatars/           # Uploaded avatars
│   └── *.css              # Page and battle styles
├── docs/
│   └── screenshots/       # README screenshots
├── db.js                  # MySQL connection
├── db.sql                 # Database schema and starter cards
├── index.js               # Express server and Socket.IO events
├── model.js               # Base database model
└── package.json
```

## Run Locally

### Requirements

- Node.js and npm
- MySQL Server

### Setup

1. Install the dependencies:

   ```bash
   npm install
   ```

2. Create the database and seed it with the starter cards:

   ```bash
   mysql -u root -p < db.sql
   ```

   The script creates the `card_game` database and the users, cards, and match history tables. It also inserts the starter cards; run the script only once.

3. Configure the MySQL connection and session secret in the root `config.json`. The application uses these fields:

   ```json
   {
     "host": "localhost",
     "user": "your_mysql_user",
     "password": "your_mysql_password",
     "database": "card_game",
     "connectionLimit": 10,
     "secret": "replace-with-a-long-random-secret"
   }
   ```

   Do not publish real passwords or your session secret.

4. Start the server:

   ```bash
   npm start
   ```

5. Open [http://localhost:3000](http://localhost:3000).

## Game Modes

Mode settings are defined in `client/gameConfig.json`, which includes `defaultGameMode` and `blitz`. Private lobbies also provide configurable match settings. The default mode starts players with 100 HP and 100 gold, with 15 seconds per turn.
