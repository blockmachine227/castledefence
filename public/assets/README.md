# Custom Sprite Assets (`public/assets/`)

이 폴더에 아래 파일명으로 PNG 이미지를 배치하면 `AssetManager`가 자동으로 로컬 스프라이트를 최우선으로 렌더링합니다.
파일이 없는 항목은 자동으로 온라인 게임 아이콘(Game Icons) 스프라이트로 폴백되며, 오프라인 시 기본 도형 그래픽으로 표시됩니다.

## 지원 파일명 목록
- **타워 (기본 4종)**: `tower_barracks.png`, `tower_archer.png`, `tower_mage.png`, `tower_artillery.png`
- **타워 (4티어 8종)**: `tower_paladins.png`, `tower_barbarians.png`, `tower_rangers.png`, `tower_musketeers.png`, `tower_arcane_wizard.png`, `tower_sorcerer.png`, `tower_big_bertha.png`, `tower_tesla.png`
- **영웅 (4종)**: `hero_tank.png`, `hero_archer.png`, `hero_mage.png`, `hero_swordsman.png`
- **적 (5종)**: `enemy_goblin.png`, `enemy_knight.png`, `enemy_acolyte.png`, `enemy_harpy.png`, `enemy_boss.png`
- **아군 유닛 & 성채**: `unit_soldier.png`, `unit_golem.png`, `castle.png`
