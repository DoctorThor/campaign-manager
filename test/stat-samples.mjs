// Made-up monsters, laid out the ways stat blocks get copied: a wrapped 2014 page, a 2024 page, and Homebrewery Markdown
export const OLD = `Mire Drake
Large dragon, neutral evil
Armor Class 15 (natural armor)
Hit Points 60 (8d10 + 16)
Speed 30 ft., swim 40 ft.
STR
18 (+4)
DEX
14 (+2)
CON
15 (+2)
INT
6 (−2)
WIS
12 (+1)
CHA
8 (−1)
Saving Throws Con +5, Wis −1
Skills Perception +3
Damage Resistances cold; bludgeoning, piercing, and slashing from
nonmagical attacks
Condition Immunities poisoned
Senses darkvision 60 ft., passive Perception 13
Languages —
Challenge 1/2 (100 XP)
Proficiency Bonus +2
Amphibious. The drake can breathe air
and water.
Speed Burst. The drake doubles its speed until the end of the turn.
Actions
Multiattack. The drake makes two attacks: one with its bite and one
with its tail.
Bite. Melee Weapon Attack: +6 to hit, reach 10 ft., one target. Hit: 15
(2d10 + 4) piercing damage.
Legendary Actions
The drake can take 2 legendary actions, choosing from the options below.
Tail (Costs 2 Actions). The drake makes a tail attack.
Bog Witch
Medium or Small Fey (Hag), Typically Chaotic Evil
AC 12\t\tInitiative +1 (11)
HP 22 (4d8 + 4)
Speed 30 ft.
\t\tMod\tSave
STR\t8\t−1\t−1
DEX\t13\t+1\t+3
CON\t12\t+1\t+1
\t\tMod\tSave
INT\t10\t+0\t+0
WIS\t14\t+2\t+4
CHA\t15\t+2\t+2
Gear Dagger
Immunities Cold, Poison; Charmed, Poisoned
Senses Darkvision 60 ft.; Passive Perception 12
Languages Common, Sylvan
CR 1 (XP 200; PB +2)
Traits
Spellcasting. The witch casts one of the following spells (spell save DC 12):
At Will: Mage Hand, Minor Illusion
1/Day Each: Fog Cloud
Actions
Claw. Melee Attack Roll: +3, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage.
Hex Gaze. Wisdom Saving Throw: DC 12, one creature within 30 feet.
Failure: The target has the Frightened condition.`;
export const BREW = `> ## Rust Golem
> *Large construct, unaligned*
> ___
> - **Armor Class** 17
> - **Hit Points** 93 (11d10 + 33)
> - **Speed** 25 ft.
> ___
>| STR | DEX | CON | INT | WIS | CHA |
>|:---:|:---:|:---:|:---:|:---:|:---:|
>|19 (+4)|9 (-1)|17 (+3)|3 (-4)|11 (+0)|1 (-5)|
> ___
> - **Damage Immunities** poison, psychic
> - **Senses** darkvision 60 ft., passive Perception 10
> - **Challenge** 5 (1,800 XP)
> ___
> ***Immutable Form.*** The golem is immune to any effect that would alter its form.
>
> ### Actions
> ***Slam.*** *Melee Weapon Attack:* +7 to hit, reach 5 ft., one target. *Hit:* 13 (2d8 + 4) bludgeoning damage.
>
> The target rusts:
> - its armor
> - its weapon`;
// A Fantasy Statblocks note, with the slips such notes tend to have
export const NOTE = `---
tags: [monster]
---
Some words about it.
\`\`\`statblock
layout: Basic 5e Layout
image: 
name: Sun Cat
size: Large
type: Celestial
subtype: 
alignment: Lawful Good
ac: 17 (Bright Hide)
hp: 155 (15d10 + 75)
hit_dice: (15d10+75)
speed: 60 ft,
stats: [22,17,18,11,14,17]
saves:
  - STR: 9
  - Con: 7
skillsaves:
  - Stealth: 66
cr: 1/2
spells:
  - At Will: light
  - 
traits:
  - name: Sun Powered.
    desc: "It heals 10 \\"or so\\" in sunlight."
actions:
  - name: _**Bite.**_
    desc: _Melee Weapon Attack:_ +10 to hit. Hit&colon; 15 (3d8 + 6) piercing damage.
lair_actions:
  - name: Solstice
    desc: >-
      The floor
      glows.
oriented_actions:
  - name: Round 1&colon; Pounce
    desc: It moves.
\`\`\`
\`\`\`statblock
monster: Ogre
\`\`\`
`;
// MCDM's 5e layout: rating and role beside the name, XP beside the type, villain actions, lists of spells
export const LEAD = `Ash Regent
CR 10 Leader
Medium Humanoid (Human), Chaotic Evil
5,900 XP
Armor Class 17 (breastplate)
Hit Points 150 (20d8 + 60)
Speed 30 ft.
STR DEX CON INT WIS CHA
12 (+1) 14 (+2) 16 (+3) 13 (+1) 12 (+1) 20 (+5)
Saving Throws Con +7, Cha +9
Senses passive Perception 11
Languages Common
Proficiency Bonus +4
Cinder Cloak. Creatures that touch the regent take 5 (1d10) fire damage.
Actions
Multiattack. The regent makes two Ember Lash attacks.
Ember Lash. Melee or Ranged Weapon Attack: +9 to hit, reach 10 ft.,
one target. Hit: 16 (2d10 + 5) fire damage.
Bonus Actions
Fan the Flames (Recharge 5–6). An ally within 60 feet moves.
Pact Magic
At will: detect magic, light
3/rest: fireball, fly
Mythic Actions
If the regent's mythic trait is active, they can use the options below.
Blaze. The regent moves.
Villain Actions
The regent has three villain actions. They can take each action once.
Action 1: Kneel! Each enemy within 60 feet must make a saving throw.
Action 2: Rain of Ash. Ash falls.
Action 3: Burn It All. The regent explodes.`;
export const MINION = `Ash Duplicate CR 8 Minion
Medium Construct, Any Alignment 485 XP
Armor Class 15
Hit Points 15
Speed 30 ft.
STR 16 (+3) DEX 14 (+2) CON 14 (+2) INT 6 (-2) WIS 10 (+0) CHA 10 (+0)
Senses passive Perception 10
Languages Common
Proficiency Bonus +3
Minion. If the duplicate takes damage from an attack, they die.
Actions
Lash (Group Attack). Melee Weapon Attack: +6 to hit, reach 5 ft., one target. Hit: 4 fire damage.`;

// how Google Drive writes out a PDF: a blank line after every line, stars for slant, and the rating at the very end. Made up, as is everything here
export const DRIVE = `|  |
| :-: |
| [**Page 7**]() |

**Cinder Warden**

*Large Fiend (Demon, Category 3),*

*Typically Chaotic Evil*

**Armor Class** 16 (natural armor)

**Hit Points** 95 (10d10 + 40)

**Souls** 2 (1d4)

**Speed** 30 ft.

**STR**

**DEX**

**CON**

**INT**

**WIS**

**CHA**

18 (+4) 12 (+1) 18 (+4) 8 (−1) 12 (+1) 10 (+0)

**Skills** Athletics +7, Perception +4,

Survival +4

**Damage Resistances** cold; bludgeoning, piercing, and slashing

from mundane attacks

**Senses** darkvision 60 ft., passive

Perception 14

**Languages** Abyssal

**Proficiency Bonus** +3

***Heat Shimmer.*** Attacks against the warden from farther than

30 feet away have disadvantage.

**ACTIONS**

***Brand.** Melee Weapon Attack:* +7 to hit, reach 5 ft., one target.

*Hit:* 13 (2d8 + 4) fire damage. The target is marked until it fin-

ishes a rest.

***Spit Coals (Recharges after a Short***

***Rest).*** Each creature nearby takes 7 (2d6)

fire damage\\!

**Utility Spells**

The warden can cast the following spells (spell save DC 13):

At will: *light*A*, message*A

**CR 5 Brute**

1,750 XP

**Wardens at Home**

Hunting. Wardens hunt at night.

-----

**Cinder Pup Companion**

*Small Beast, Unaligned*

**Armor Class** 12 plus PB (natural armor)

**Hit Points** 5 + five times caregiver’s level (number of

d8 Hit Dice equal to their caregiver’s level)

**Speed** 30 ft.

**STR**

**DEX**

**CON**

**INT**

**WIS**

**CHA**

9 (−1) 15 (+2) 13 (+1) 4 (−3) 12 (+1) 11 (+0)

**Saving Throws** Dex +2 plus PB

**Senses** passive Perception 12

**Proficiency Bonus (PB)** equals the caregiver’s bonus

**ACTIONS**

***Signature Attack (Bite).** Melee Weapon Attack:* +3 plus PB to

hit, reach 5 ft., one target. *Hit:* 1d6 plus PB fire damage.

***1st Level: Flare Up\\! (2 Ferocity).*** The pup glows.

**Companion**

**Optional Pup Features**

**Feature**

***Swimmer.*** The pup can swim.`;
