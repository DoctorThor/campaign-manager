# The stat block format

Rules > Monsters > **Import monsters** reads monsters from pasted text or from `.md`, `.txt` and `.yaml` files, one or many at a time. It shows what it understood before anything is saved.

A monster looks like a stat block in a book:

```
# Ash Hound
Medium fiend, neutral evil
AC 14 (natural armor)
HP 39 (6d8 + 12)
Speed 40 ft.
STR 16  DEX 14  CON 14  INT 6  WIS 12  CHA 8
Saves Dex +4
Skills Perception +5, Stealth +4
Resists cold
Immune to fire, Poisoned
Senses darkvision 60 ft., passive Perception 15
Languages understands Infernal but can't speak
CR 2

## Traits
Ember Trail. The hound leaves glowing tracks that fade after 1 hour.

## Actions
Multiattack. The hound makes two Bite attacks.
Bite. Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage plus 3 (1d6) Fire damage.

## Reactions
Flare. When a creature hits the hound with a melee attack, that creature takes 3 (1d6) Fire damage.
```

- The name comes first. The line under it holds size, type and alignment. The `#` is optional when that line is there.
- The other lines at the top can come in any order, and any of them can be left out. The import screen says what was missing and what it used instead.
- `Vulnerable to` takes damage types. `Immune to` takes damage types and conditions together. `Immune to damage` and `Immune to conditions` keep them apart.
- Headings: Traits, Actions, Bonus actions, Reactions, Legendary actions, Mythic actions, Lair actions, Villain actions. Pact Magic, Powers, Utility Spells and the like become a trait with the list of spells under it.
- An ability is its name, a full stop and what it does. The name can be bold (`**Bite.** ...`), which is safest for a name with lowercase words in it. Lines that follow without a name belong to the ability above.
- The `CR` line can also hold a role and the XP, when that is not what the rating normally gives: `CR 8 Minion (485 XP)`.
- `Source: Tome of Tides` says which book, pack or website it is from, which Rules can be filtered by. The box on the import screen gives the same source to every monster that does not name its own.
- Villain actions can be numbered: `Action 1: Kneel! Each enemy ...`
- For several monsters, put one after the other. A line of `---` between them is fine but not needed.

**Copy as text** under any monster in Rules writes it out in this format, which is a quick way to start a variation.

## Also read

- Stat blocks copied out of the 2014 and 2024 books or D&D Beyond, also when long lines were broken in two, when words were split with a hyphen, or when all line breaks were lost
- A longer piece of text with one or more stat blocks somewhere in it. The story around them is left out. When nothing marks where the last ability ends and the story goes on, the text after it stays in that ability, so look it over
- MCDM's 5e stat blocks, as in *Flee, Mortals!*, with the rating and role beside the name and the XP beside the type, or at the end of the block. Companions and retainers, whose numbers grow with a level, are read as they are at level 1, and a trait named *Grows with level* keeps the full rule. Those of Draw Steel, their own game, are recognized but not added, since its numbers do not fit 5e
- Homebrewery Markdown
- Obsidian notes made for the Fantasy Statblocks plugin: `statblock` code blocks, with `monster:` to build on a monster the app has, and `statblock: true` notes. Spells become a Spellcasting trait, regional effects join the lair actions, and "oriented" actions become villain actions
