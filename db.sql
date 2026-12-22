-- Active: 1777710394099@@127.0.0.1@3306@card_games_web
CREATE DATABASE IF NOT EXISTS card_game;

USE card_game;

CREATE TABLE IF NOT EXISTS users (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    login      VARCHAR(50)  NOT NULL UNIQUE,
    nickname   VARCHAR(50)  NOT NULL,
    password   VARCHAR(255) NOT NULL,
    email      VARCHAR(100) NOT NULL UNIQUE,
    status     ENUM('admin', 'user') NOT NULL DEFAULT 'user',
    avatar     VARCHAR(255) DEFAULT 'default', 
    wins       INT NOT NULL DEFAULT 0,
    battles    INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS cards (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(50) NOT NULL,
    type        ENUM('atk', 'def', 'heal') NOT NULL,
    image_path  VARCHAR(255) NOT NULL,
    attack      INT NOT NULL DEFAULT 0,
    defense     INT NOT NULL DEFAULT 0,
    heal        INT NOT NULL DEFAULT 0,
    cost        INT NOT NULL DEFAULT 10,
    rarity      ENUM('common', 'rare', 'epic'),
    lore        TEXT
);

INSERT INTO cards (name, type, image_path, attack, defense, heal, cost, rarity, lore) VALUES
-- ATK 
('Thor', 'atk', '/cards/Thor.png', 30, 0, 0, 50, 'epic', 'The Asgardian God of Thunder, Thor Odinson wields the enchanted hammer Mjolnir to defend the Nine Realms.'),
('Spider-Man', 'atk', '/cards/Spider-Man.png', 30, 0, 0, 50, 'epic', 'Bitten by a radioactive spider, Peter Parker balances life as a teen with web-slinging heroics.'),
('Black Widow', 'atk', '/cards/Black widow.png', 25, 1, 0, 40, 'epic', 'Natalia Romanova is a world-class spy and former KGB assassin who defected to become a top Avenger.'),
('Iron Man', 'atk', '/cards/Iron Man.png', 25, 1, 0, 40, 'epic', 'Tony Stark is a billionaire industrialist who built a highly advanced powered armor suit to protect the world.'),
('Red Skull', 'atk', '/cards/Red Skull.png', 20, 3, 0, 30, 'rare', 'Johann Shmidt was a Nazi general enhanced by an imperfect version of the Super-Soldier Serum.'),
('Dr. Strange', 'atk', '/cards/Dr Strange card.png', 20, 3, 0, 30, 'rare', 'Stephen Strange is the Sorcerer Supreme, protector of Earth against magical threats.'),
('Magneto', 'atk', '/cards/magneto.png', 20, 3, 0, 30, 'rare', 'Max Eisenhardt is a powerful Alpha-level mutant with the ability to generate and control magnetic fields.'),
('Deadpool', 'atk', '/cards/Deadpool card.png', 20, 3, 0, 30, 'rare', 'The Merc with a Mouth with an insane healing factor and a tendency to break the fourth wall.'),
('Wolverine', 'atk', '/cards/Wolverine.png', 15, 3, 0, 20, 'rare', 'Logan is a mutant with an unbreakable skeleton and a fierce regenerative healing factor.'),
('Hela', 'atk', '/cards/Hela.png', 15, 3, 0, 20, 'rare', 'Hela is the Asgardian Goddess of Death and ruler of Hel, possessing vast mystical power and control over the dead.'),
('Punisher', 'atk', '/cards/punisher.png', 10, 3, 0, 15, 'common', 'Driven by the murder of his family, Frank Castle employs lethal force to wage a one-man war on crime.'),
('Wanda Maximoff', 'atk', '/cards/Wanda Maximoff.png', 10, 3, 0, 15, 'common', 'A powerful sorceress who can manipulate Chaos Magic, alter reality, and unleash devastating hex bolts.'),
('Iron Fist', 'atk', '/cards/iron-fist.png', 10, 3, 0, 15, 'common', 'Danny Rand trained in K''un-Lun, gaining the ability to focus his chi into his devastating fist.'),
('Shang-Chi', 'atk', '/cards/Shang-Chi.png', 10, 3, 0, 15, 'common', 'Raised to become a deadly assassin, Shang-Chi rebelled and became the greatest martial artist on Earth.'),
('Hawkeye', 'atk', '/cards/hawkeye.png', 5, 3, 0, 10, 'common', 'Clint Barton is an unparalleled marksman who uses custom trick arrows to fight alongside the Avengers.'),
('Star-Lord', 'atk', '/cards/Star Lord.png', 5, 3, 0, 10, 'common', 'Peter Quill is a half-human, half-Celestial adventurer who leads the Guardians of the Galaxy.'),
('Mr. Fantastic', 'atk', '/cards/Mr Fantastic.png', 5, 3, 0, 10, 'common', 'Reed Richards possesses a genius-level intellect and the ability to stretch his body.'),
('Cyclops', 'atk', '/cards/Cyclops.png', 5, 3, 0, 10, 'common', 'Scott Summers projects a beam of ruby-colored concussive force from his eyes, acting as the leader of the X-Men.'),
-- DEF 
('Captain America', 'def', '/cards/Captain America.png', 0, 20, 0, 40, 'epic', 'Steve Rogers was enhanced to the peak of human perfection by the Super-Soldier Serum.'),
('Hulk', 'def', '/cards/Hulk.png', 0, 20, 0, 40, 'epic', 'After being exposed to gamma radiation, Dr. Bruce Banner transforms into a towering, rage-fueled behemoth.'),
('The Thing', 'def', '/cards/The Thing.png', 3, 10, 0, 20, 'rare', 'Exposed to cosmic rays, Ben Grimm mutated into a monstrous being with rock-like skin.'),
('Colossus', 'def', '/cards/Colossus.png', 3, 10, 0, 20, 'rare', 'Piotr Rasputin is a mutant who can transform his entire body into organic steel.'),
('Groot', 'def', '/cards/Groot.png', 5, 8, 0, 15, 'common', 'Groot is a Flora colossus, a being of wood and leaves who can regrow and heal limbs.'),
('Juggernaut', 'def', '/cards/Juggernaut.png', 5, 8, 0, 15, 'common', 'Cain Marko is empowered by the Crimson Gem of Cyttorak, becoming an unstoppable force of destruction.'),
-- HEAL 
('Anti-Venom', 'heal', '/cards/anti-venom.png', 0, 0, 20, 40, 'epic', 'Eddie Brock was infused with negative-charged energy, creating the healing Anti-Venom.'),
('Silver Surfer', 'heal', '/cards/Silver Surfer.png', 0, 0, 20, 40, 'epic', 'Norrin Radd sacrificed his humanity to serve Galactus, wielding the Power Cosmic.'),
('Mantis', 'heal', '/cards/Mantis.png', 0, 3, 15, 25, 'rare', 'A highly skilled martial artist and empath who can sense and influence the emotions of others.'),
('Loki', 'heal', '/cards/Loki.png', 0, 3, 15, 25, 'rare', 'The God of Mischief, utilizing sorcery and tricks to manipulate the flow of battle.'),
('Rocket Raccoon', 'heal', '/cards/Rocket.png', 0, 5, 10, 15, 'common', 'A genetically engineered, heavily modified raccoon who serves as a master tactician and weapons expert.'),
('Invisible Woman', 'heal', '/cards/Invisible woman.png', 0, 5, 10, 15, 'common', 'Sue Storm gained the ability to turn invisible and project solid force fields.');

CREATE TABLE IF NOT EXISTS match_history (
    id                INT AUTO_INCREMENT PRIMARY KEY,
    user_id           INT NOT NULL,
    opponent_nickname VARCHAR(50) NOT NULL,
    rounds            INT NOT NULL,
    cards_atk         INT NOT NULL DEFAULT 0,
    cards_def         INT NOT NULL DEFAULT 0,
    cards_heal        INT NOT NULL DEFAULT 0,
    result            ENUM('win', 'loss', 'draw') NOT NULL,
    played_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    mode              ENUM('normal', 'lobby') DEFAULT 'normal',
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
