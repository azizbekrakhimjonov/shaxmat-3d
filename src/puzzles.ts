export type PuzzleDifficulty = 'easy' | 'medium' | 'hard';

export interface ChessPuzzle {
  id: number;
  title: string;
  theme: string;
  difficulty: PuzzleDifficulty;
  fen: string;
  moves: string[];
  hint: string;
}

export const CHESS_PUZZLES: ChessPuzzle[] = [
  {
    "id": 1,
    "title": "Scholar's Strike",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
    "moves": [
      "h5f7"
    ],
    "hint": "Attack f7 with the Queen supported by your Bishop on c4."
  },
  {
    "id": 2,
    "title": "Corridor Back Rank",
    "theme": "Back Rank Mate",
    "difficulty": "easy",
    "fen": "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d1d8"
    ],
    "hint": "Send your Rook straight to the unguarded 8th rank."
  },
  {
    "id": 3,
    "title": "Shadow Corridor",
    "theme": "Back Rank Mate",
    "difficulty": "easy",
    "fen": "2r3k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1",
    "moves": [
      "c8c1"
    ],
    "hint": "Strike on the 1st rank where White's King is trapped."
  },
  {
    "id": 4,
    "title": "Royal Battery",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "r1bqk2r/pppp1ppp/2n5/2b1p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
    "moves": [
      "f3f7"
    ],
    "hint": "Queen and Bishop converge on the weak f7 pawn."
  },
  {
    "id": 5,
    "title": "Knight & Rook Cage",
    "theme": "Arabian Mate",
    "difficulty": "easy",
    "fen": "7k/8/5K2/6N1/8/8/8/3R4 w - - 0 1",
    "moves": [
      "d1d8"
    ],
    "hint": "King and Knight guard g7 and h7; mate on the back rank with your Rook."
  },
  {
    "id": 6,
    "title": "Smothered Corner",
    "theme": "Smothered Mate",
    "difficulty": "easy",
    "fen": "6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1",
    "moves": [
      "h6f7"
    ],
    "hint": "Leap your Knight to f7 to smother the cornered King."
  },
  {
    "id": 7,
    "title": "Dovetail Finale",
    "theme": "Dovetail Mate",
    "difficulty": "easy",
    "fen": "8/8/3p1p2/4k3/8/4K3/2Q5/8 w - - 0 1",
    "moves": [
      "c2e4"
    ],
    "hint": "Black pawns block escape behind the King; strike on e4."
  },
  {
    "id": 8,
    "title": "Swallow's Tail",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "3rkr2/8/8/4K3/8/1Q6/8/8 w - - 0 1",
    "moves": [
      "b3e6"
    ],
    "hint": "Place your Queen directly in front of the trapped Black King."
  },
  {
    "id": 9,
    "title": "Fool's Counter",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
    "moves": [
      "d8h4"
    ],
    "hint": "Unleash the Queen onto the open h4-e1 diagonal."
  },
  {
    "id": 10,
    "title": "Lawnmower Finish",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "4k3/1R6/8/8/8/8/8/R5K1 w - - 0 1",
    "moves": [
      "a1a8"
    ],
    "hint": "One Rook guards the 7th rank while the other seals the 8th."
  },
  {
    "id": 11,
    "title": "Bishop & Queen Kiss",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "6kr/5ppp/8/8/2B5/8/5Q2/6K1 w - - 0 1",
    "moves": [
      "f2f7"
    ],
    "hint": "Capture f7 under the protection of your Bishop."
  },
  {
    "id": 12,
    "title": "Dark Battery Kiss",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "6k1/5q2/8/2b5/8/8/5PPP/6KR b - - 0 1",
    "moves": [
      "f7f2"
    ],
    "hint": "Strike f2 supported by your dark-squared Bishop."
  },
  {
    "id": 13,
    "title": "Opera Finale",
    "theme": "Opera Mate",
    "difficulty": "easy",
    "fen": "3rkb1r/p4ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 1",
    "moves": [
      "d1d8"
    ],
    "hint": "Your Bishop on g5 defends d8 for the Rook."
  },
  {
    "id": 14,
    "title": "Knight-Backed Queen",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "5rk1/5ppp/8/6N1/8/8/7Q/6K1 w - - 0 1",
    "moves": [
      "h2h7"
    ],
    "hint": "Knight on g5 supports the Queen landing on h7."
  },
  {
    "id": 15,
    "title": "Corner Sentinel",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "3r2k1/5pp1/6N1/8/8/8/7Q/6K1 w - - 0 1",
    "moves": [
      "h2h8"
    ],
    "hint": "Your Knight on g6 shields the Queen on h8."
  },
  {
    "id": 16,
    "title": "Damiano Spear",
    "theme": "Damiano Mate",
    "difficulty": "easy",
    "fen": "5rk1/6p1/6P1/8/8/8/7Q/6K1 w - - 0 1",
    "moves": [
      "h2h7"
    ],
    "hint": "Your g6 pawn defends the Queen on h7."
  },
  {
    "id": 17,
    "title": "Obsidian Damiano",
    "theme": "Damiano Mate",
    "difficulty": "easy",
    "fen": "6k1/7q/8/8/8/6p1/6P1/5RK1 b - - 0 1",
    "moves": [
      "h7h2"
    ],
    "hint": "Your g3 pawn shields the Queen landing on h2."
  },
  {
    "id": 18,
    "title": "Anastasia Finish",
    "theme": "Anastasia Mate",
    "difficulty": "easy",
    "fen": "8/4N1pk/8/8/8/6K1/3R4/8 w - - 0 1",
    "moves": [
      "d2h2"
    ],
    "hint": "Swing your Rook onto the h-file while your Knight guards g8 and g6."
  },
  {
    "id": 19,
    "title": "Long Diagonal Queen",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "6k1/5ppp/8/4N3/8/8/6Q1/6K1 w - - 0 1",
    "moves": [
      "g2a8"
    ],
    "hint": "Knight covers f7 while the Queen fires down to a8."
  },
  {
    "id": 20,
    "title": "Blind Swine Mate",
    "theme": "Blind Swine Mate",
    "difficulty": "easy",
    "fen": "6k1/5R2/6K1/8/8/8/3R4/8 w - - 0 1",
    "moves": [
      "d2d8"
    ],
    "hint": "Use your Rooks to seal the 7th and 8th ranks."
  },
  {
    "id": 21,
    "title": "Epaulette Crown",
    "theme": "Epaulette Mate",
    "difficulty": "easy",
    "fen": "3rkr2/8/8/8/8/1Q6/8/4K3 w - - 0 1",
    "moves": [
      "b3e6"
    ],
    "hint": "Black's Rooks trap their own King on both flanks."
  },
  {
    "id": 22,
    "title": "Hook Trap",
    "theme": "Hook Mate",
    "difficulty": "easy",
    "fen": "6rk/7p/5N2/6P1/8/8/7R/6K1 w - - 0 1",
    "moves": [
      "h2h7"
    ],
    "hint": "Capture h7 with your Rook supported by your pawn-guarded Knight."
  },
  {
    "id": 23,
    "title": "Royal Promotion",
    "theme": "Promotion Mate",
    "difficulty": "easy",
    "fen": "6k1/4Pppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
    "moves": [
      "e7e8q"
    ],
    "hint": "Promote your e-pawn to a Queen for instant back-rank mate."
  },
  {
    "id": 24,
    "title": "Underpromotion Knight",
    "theme": "Underpromotion",
    "difficulty": "easy",
    "fen": "6br/5Ppk/6p1/6K1/8/8/8/8 w - - 0 1",
    "moves": [
      "f7f8n"
    ],
    "hint": "Promote to a Knight on f8 — only a Knight delivers checkmate!"
  },
  {
    "id": 25,
    "title": "Diagonal Sniper",
    "theme": "Mate in 1",
    "difficulty": "easy",
    "fen": "6k1/5pp1/7p/8/8/2B5/6Q1/6K1 w - - 0 1",
    "moves": [
      "g2g7"
    ],
    "hint": "The Bishop on c3 aims squarely at g7 for Queen mate."
  },
  {
    "id": 26,
    "title": "Family Knight Fork",
    "theme": "Knight Fork",
    "difficulty": "easy",
    "fen": "r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1",
    "moves": [
      "b5c7",
      "e8d8",
      "c7a8"
    ],
    "hint": "Leap your Knight to c7 to fork King and Rook."
  },
  {
    "id": 27,
    "title": "Royal Knight Fork",
    "theme": "Knight Fork",
    "difficulty": "easy",
    "fen": "4k3/8/q7/1N6/8/8/8/4K3 w - - 0 1",
    "moves": [
      "b5c7",
      "e8d8",
      "c7a6"
    ],
    "hint": "Fork the Black King and Queen with your Knight on c7."
  },
  {
    "id": 28,
    "title": "Queen Back-Rank Fork",
    "theme": "Queen Fork",
    "difficulty": "easy",
    "fen": "6k1/5p1p/6p1/r7/8/8/5PPP/3Q2K1 w - - 0 1",
    "moves": [
      "d1d8",
      "g8g7",
      "d8a5"
    ],
    "hint": "Check on d8 first, then capture the undefended Rook on a5."
  },
  {
    "id": 29,
    "title": "Pawn Fork Ambush",
    "theme": "Pawn Fork",
    "difficulty": "easy",
    "fen": "6k1/5ppp/2r1n3/8/3P4/8/5PPP/4R1K1 w - - 0 1",
    "moves": [
      "d4d5",
      "c6c7",
      "d5e6"
    ],
    "hint": "Push your d-pawn forward to attack both Rook and Knight."
  },
  {
    "id": 30,
    "title": "Pinned Queen Loot",
    "theme": "Pin",
    "difficulty": "easy",
    "fen": "6k1/5p2/4q3/8/8/8/B7/6K1 w - - 0 1",
    "moves": [
      "a2e6",
      "f7e6",
      "g1f2"
    ],
    "hint": "Capture the Queen pinned against her own King."
  },
  {
    "id": 31,
    "title": "File Skewer Win",
    "theme": "Skewer",
    "difficulty": "easy",
    "fen": "4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1",
    "moves": [
      "a1e1",
      "e5d6",
      "e1e8"
    ],
    "hint": "Check the King on e5 to win the Queen behind it on e8."
  },
  {
    "id": 32,
    "title": "Diagonal Skewer",
    "theme": "Skewer",
    "difficulty": "easy",
    "fen": "6q1/8/4k3/8/8/1P6/8/5B1K w - - 0 1",
    "moves": [
      "f1c4",
      "e6d7",
      "c4g8"
    ],
    "hint": "Bring your Bishop to c4 to skewer King and Queen."
  },
  {
    "id": 33,
    "title": "Black Knight Fork",
    "theme": "Knight Fork",
    "difficulty": "easy",
    "fen": "4k3/8/8/8/3n4/8/8/R3K3 b - - 0 1",
    "moves": [
      "d4c2",
      "e1d2",
      "c2a1"
    ],
    "hint": "Jump to c2 to fork White's King and Rook."
  },
  {
    "id": 34,
    "title": "Discovered Check Loot",
    "theme": "Discovered Check",
    "difficulty": "easy",
    "fen": "4k3/8/8/1q6/4N3/2P5/8/4R1K1 w - - 0 1",
    "moves": [
      "e4d6",
      "e8d8",
      "d6b5"
    ],
    "hint": "Jump your Knight to d6 with discovered check to fork King and Queen."
  },
  {
    "id": 35,
    "title": "Black Queen Fork",
    "theme": "Queen Fork",
    "difficulty": "easy",
    "fen": "6k1/5ppp/8/8/R7/7P/3q1PP1/6K1 b - - 0 1",
    "moves": [
      "d2d1",
      "g1h2",
      "d1a4"
    ],
    "hint": "Check White's King on d1, then win the Rook on a4."
  },
  {
    "id": 36,
    "title": "Opera House Sacrifice",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 1",
    "moves": [
      "b3b8",
      "d7b8",
      "d1d8"
    ],
    "hint": "Sacrifice your Queen on b8, deflecting the Knight before Rd8#."
  },
  {
    "id": 37,
    "title": "Philidor Smothered",
    "theme": "Smothered Mate",
    "difficulty": "medium",
    "fen": "r4r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1",
    "moves": [
      "b3g8",
      "f8g8",
      "h6f7"
    ],
    "hint": "Sacrifice the Queen on g8, forcing Rxg8 before Nf7#."
  },
  {
    "id": 38,
    "title": "Battery Sacrifice",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "r1b2rk1/pp1p1ppp/1qn5/8/2B5/2P2Q2/P4PPP/4R1K1 w - - 0 1",
    "moves": [
      "f3f7",
      "f8f7",
      "e1e8"
    ],
    "hint": "Sacrifice the Queen on f7 to pull the Rook off the back rank."
  },
  {
    "id": 39,
    "title": "Silent Queen Threat",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "5rk1/5p1p/6p1/8/3B4/8/5Q2/6K1 w - - 0 1",
    "moves": [
      "f2f6",
      "f8e8",
      "f6g7"
    ],
    "hint": "Infiltrate quietly with Qf6 to create an unstoppable threat on g7."
  },
  {
    "id": 40,
    "title": "Promotion Corridor",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "2r3k1/4Pppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d1d8",
      "c8d8",
      "e7d8q"
    ],
    "hint": "Deflect Black's Rook with Rd8+, then promote with checkmate."
  },
  {
    "id": 41,
    "title": "Morphy Corner Net",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "7k/8/5K2/6P1/8/8/8/6R1 w - - 0 1",
    "moves": [
      "f6f7",
      "h8h7",
      "g1h1"
    ],
    "hint": "Step the King to f7, forcing Kh7 before delivering Rh1#."
  },
  {
    "id": 42,
    "title": "Black Back-Rank Sac",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "3r2k1/5ppp/8/8/8/1q6/5PPP/2QR2K1 b - - 0 1",
    "moves": [
      "d8d1",
      "c1d1",
      "b3d1"
    ],
    "hint": "Sacrifice your Rook on d1 to clear the way for Qxd1#."
  },
  {
    "id": 43,
    "title": "Anastasia Queen Sac",
    "theme": "Anastasia Mate",
    "difficulty": "medium",
    "fen": "5r1k/4N1pp/8/7Q/8/2R5/8/6K1 w - - 0 1",
    "moves": [
      "h5h7",
      "h8h7",
      "c3h3"
    ],
    "hint": "Sacrifice the Queen on h7, then swing the Rook to h3#."
  },
  {
    "id": 44,
    "title": "Corner Force Battery",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "1r4k1/5ppp/8/2B5/8/8/4Q3/4R1K1 w - - 0 1",
    "moves": [
      "e2e8",
      "b8e8",
      "e1e8"
    ],
    "hint": "Shatter the 8th rank with Qe8+, then recapture with Re8#."
  },
  {
    "id": 45,
    "title": "Black Smothered Legacy",
    "theme": "Smothered Mate",
    "difficulty": "medium",
    "fen": "6k1/8/8/2b5/6n1/8/5qPP/R4R1K b - - 0 1",
    "moves": [
      "f2g1",
      "f1g1",
      "g4f2"
    ],
    "hint": "Sacrifice your Queen on g1, forcing Rxg1 before Nf2#."
  },
  {
    "id": 46,
    "title": "Dark Bishop Battery",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "6k1/5ppp/8/2b5/8/5q2/5PPP/4R1K1 b - - 0 1",
    "moves": [
      "f3f2",
      "g1h1",
      "f2e1"
    ],
    "hint": "Strike f2 with check, then slide the Queen to e1#."
  },
  {
    "id": 47,
    "title": "Obsidian Battery",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "4r1k1/5ppp/8/8/8/4q3/5PPP/3R2K1 b - - 0 1",
    "moves": [
      "e3e1",
      "d1e1",
      "e8e1"
    ],
    "hint": "Force White's Rook away with Qe1+, then Rxe1#."
  },
  {
    "id": 48,
    "title": "Legal's Finale",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "r2qkb1r/pp2nppp/3p4/2pNN1B1/2BnP3/3P4/PPP2PPP/R2bK2R w KQkq - 1 1",
    "moves": [
      "d5f6",
      "g7f6",
      "c4f7"
    ],
    "hint": "Ignore the Queen! Strike Nf6+ followed by Bxf7#."
  },
  {
    "id": 49,
    "title": "Royal Battery d8",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "r1b2rk1/ppp2ppp/8/8/2B5/5Q2/PPP2PPP/3R2K1 w - - 0 1",
    "moves": [
      "f3f7",
      "f8f7",
      "d1d8"
    ],
    "hint": "Sacrifice your Queen on f7 so your Rook conquers d8."
  },
  {
    "id": 50,
    "title": "Queen Sac on b6",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "1k6/1p6/p7/8/8/1Q6/8/1K1R4 w - - 0 1",
    "moves": [
      "b3b6",
      "b8a8",
      "d1d8"
    ],
    "hint": "Sacrifice your Queen on b6 to herd the King to a8, then Rd8#."
  },
  {
    "id": 51,
    "title": "Smothered Diagonal",
    "theme": "Smothered Mate",
    "difficulty": "medium",
    "fen": "4rr1k/6pp/7N/8/2Q5/8/8/6K1 w - - 0 1",
    "moves": [
      "c4g8",
      "f8g8",
      "h6f7"
    ],
    "hint": "Queen leaps to g8 with check, forcing Rxg8 before Nf7#."
  },
  {
    "id": 52,
    "title": "Black Corridor Queen",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "3r2k1/5ppp/8/8/8/8/2q2PPP/R2R2K1 b - - 0 1",
    "moves": [
      "d8d1",
      "a1d1",
      "c2d1"
    ],
    "hint": "Trade on d1 with your Rook first, then slam Qxd1#."
  },
  {
    "id": 53,
    "title": "Morphy Quiet Tempo",
    "theme": "Mate in 2",
    "difficulty": "medium",
    "fen": "7k/8/5K2/6P1/8/8/8/1B4R1 w - - 0 1",
    "moves": [
      "b1a2",
      "h8h7",
      "g1h1"
    ],
    "hint": "Play a quiet Bishop waiting move so Black must step to h7."
  },
  {
    "id": 54,
    "title": "Loyd Pawn Promotion",
    "theme": "Promotion Mate",
    "difficulty": "medium",
    "fen": "7k/4P3/5K2/8/8/8/8/8 w - - 0 1",
    "moves": [
      "f6g6",
      "h8g8",
      "e7e8q"
    ],
    "hint": "Cut off h7 with Kg6, then promote e7-e8=Q#."
  },
  {
    "id": 55,
    "title": "Obsidian Promotion M2",
    "theme": "Promotion Mate",
    "difficulty": "medium",
    "fen": "8/8/8/8/8/5k2/4p3/7K b - - 0 1",
    "moves": [
      "f3g3",
      "h1g1",
      "e2e1q"
    ],
    "hint": "Approach with Kg3 to trap White's King, then promote to a Queen."
  },
  {
    "id": 56,
    "title": "Queen File Deflection",
    "theme": "Deflection",
    "difficulty": "medium",
    "fen": "3r2k1/5ppp/8/1q6/8/8/1Q3PPP/4R1K1 w - - 0 1",
    "moves": [
      "b2b5",
      "f7f6",
      "f2f4"
    ],
    "hint": "Capture Black's Queen directly while back-rank mate threatens e8."
  },
  {
    "id": 57,
    "title": "Clearance Fork",
    "theme": "Clearance",
    "difficulty": "medium",
    "fen": "3q1rk1/5ppp/8/4N3/8/8/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d1d8",
      "f8d8",
      "e5f7"
    ],
    "hint": "Trade on d8 to clear the way for a decisive Knight fork on f7."
  },
  {
    "id": 58,
    "title": "Discovered Bishop Strike",
    "theme": "Discovered Attack",
    "difficulty": "medium",
    "fen": "3q2k1/5ppp/8/3B4/8/8/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d5f7",
      "g8f7",
      "d1d8"
    ],
    "hint": "Strike f7 with check, uncovering your Rook against Black's Queen."
  },
  {
    "id": 59,
    "title": "Pin & Overwhelm",
    "theme": "Knight Fork",
    "difficulty": "medium",
    "fen": "3r1rk1/5ppp/8/3N4/8/8/5PPP/3RR1K1 w - - 0 1",
    "moves": [
      "d5e7",
      "g8h8",
      "d1d8"
    ],
    "hint": "Leap to e7+ to drive the King into the corner before shattering d8."
  },
  {
    "id": 60,
    "title": "Royal Skewered Knight",
    "theme": "Skewer",
    "difficulty": "medium",
    "fen": "4k3/8/8/8/4n3/8/3R4/4K3 w - - 0 1",
    "moves": [
      "d2e2",
      "e8d8",
      "e2e4"
    ],
    "hint": "Slide the Rook to e2 to pin and win the Knight along the e-file."
  },
  {
    "id": 61,
    "title": "Windmill Knight Fork",
    "theme": "Double Attack",
    "difficulty": "medium",
    "fen": "6k1/5p2/6p1/3N4/8/2q5/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d5c3",
      "f7f5",
      "f2f4"
    ],
    "hint": "Capture the trapped Queen cleanly with your Knight."
  },
  {
    "id": 62,
    "title": "Decoy Rook Sacrifice",
    "theme": "Decoy",
    "difficulty": "medium",
    "fen": "4r1k1/5ppp/8/8/8/4B3/3Q1PPP/3R2K1 w - - 0 1",
    "moves": [
      "d2d8",
      "g7g5",
      "d8e8"
    ],
    "hint": "Exploit the open d-file to invade the back rank and win the Rook."
  },
  {
    "id": 63,
    "title": "Black Knight Fork Q+R",
    "theme": "Knight Fork",
    "difficulty": "medium",
    "fen": "3r2k1/5ppp/8/8/4n3/2Q5/5PPP/R5K1 b - - 0 1",
    "moves": [
      "e4c3",
      "f2f4",
      "f7f5"
    ],
    "hint": "Snatch the Queen or strike with a Knight fork on c3."
  },
  {
    "id": 64,
    "title": "Discovered Rook Attack",
    "theme": "Discovered Attack",
    "difficulty": "medium",
    "fen": "6k1/3r1ppp/8/8/8/3B4/3R1PPP/6K1 w - - 0 1",
    "moves": [
      "d3h7",
      "g8h7",
      "d2d7"
    ],
    "hint": "Strike h7 with check using your Bishop to uncover your Rook on d7."
  },
  {
    "id": 65,
    "title": "Deflection of Defender",
    "theme": "Deflection",
    "difficulty": "medium",
    "fen": "2r3k1/5ppp/8/8/8/2q5/2B2PPP/2R3K1 w - - 0 1",
    "moves": [
      "c2h7",
      "g8h7",
      "c1c3"
    ],
    "hint": "Check with Bxh7+ first so your Rook can take the Queen next!"
  },
  {
    "id": 66,
    "title": "Queen & Knight Fork",
    "theme": "Knight Fork",
    "difficulty": "medium",
    "fen": "r3k3/5ppp/8/1N6/8/8/5PPP/6K1 w - - 0 1",
    "moves": [
      "b5c7",
      "e8d8",
      "c7a8"
    ],
    "hint": "Jump to c7 to fork King and Rook."
  },
  {
    "id": 67,
    "title": "Between-Move Capture",
    "theme": "Zwischenzug",
    "difficulty": "medium",
    "fen": "3r2k1/5ppp/8/3q4/8/8/3R1PPP/3Q2K1 w - - 0 1",
    "moves": [
      "d2d5",
      "d8d5",
      "d1d5"
    ],
    "hint": "Eliminate Black's Queen along the d-file with tempo."
  },
  {
    "id": 68,
    "title": "Black Fork King & Rook",
    "theme": "Knight Fork",
    "difficulty": "medium",
    "fen": "6k1/5ppp/8/8/3n4/8/5PPP/R3K3 b - - 0 1",
    "moves": [
      "d4c2",
      "e1d2",
      "c2a1"
    ],
    "hint": "Leap to c2 to fork White's King and Rook."
  },
  {
    "id": 69,
    "title": "Pin & Win Queen",
    "theme": "Pin",
    "difficulty": "medium",
    "fen": "4rk2/5ppp/8/8/4q3/8/4RPPP/6K1 w - - 0 1",
    "moves": [
      "e2e4",
      "e8e4",
      "f2f4"
    ],
    "hint": "Capture the Queen pinned to the Rook on e8."
  },
  {
    "id": 70,
    "title": "Knight Fork Queen & King",
    "theme": "Knight Fork",
    "difficulty": "medium",
    "fen": "6k1/3q1ppp/8/2N5/8/8/5PPP/6K1 w - - 0 1",
    "moves": [
      "c5d7",
      "f7f5",
      "f2f4"
    ],
    "hint": "Strike d7 to capture the Queen while shielding the back rank."
  },
  {
    "id": 71,
    "title": "Anastasia 3-Move",
    "theme": "Mate in 3",
    "difficulty": "hard",
    "fen": "5rk1/6pp/8/3N3Q/8/2R5/8/6K1 w - - 0 1",
    "moves": [
      "d5e7",
      "g8h8",
      "h5h7",
      "h8h7",
      "c3h3"
    ],
    "hint": "First drive the King to h8 with Ne7+, then sacrifice on h7 before Rh3#!"
  },
  {
    "id": 72,
    "title": "Black Anastasia 3-Move",
    "theme": "Mate in 3",
    "difficulty": "hard",
    "fen": "6k1/8/2r5/8/3n3q/8/6PP/5RK1 b - - 0 1",
    "moves": [
      "d4e2",
      "g1h1",
      "h4h2",
      "h1h2",
      "c6h6"
    ],
    "hint": "Play Ne2+ to herd White's King to h1, then Qxh2+ Kxh2 Rh6#!"
  },
  {
    "id": 73,
    "title": "Queen & Pawn Box M3",
    "theme": "Mate in 3",
    "difficulty": "hard",
    "fen": "6k1/5p2/5Pp1/8/8/5Q2/8/6K1 w - - 0 1",
    "moves": [
      "f3a8",
      "g8h7",
      "a8f8",
      "g6g5",
      "f8g7"
    ],
    "hint": "Swing Qa8+ to the back rank, infiltrate f8, and finish on g7#."
  },
  {
    "id": 74,
    "title": "Boden's Crossfire",
    "theme": "Boden's Mate",
    "difficulty": "hard",
    "fen": "2kr4/ppp5/8/8/4B3/1Q6/P7/3B2K1 w - - 0 1",
    "moves": [
      "d1g4",
      "c8b8",
      "b3b7"
    ],
    "hint": "Lift your Bishop to g4+ to tighten the net before Qb7#."
  },
  {
    "id": 75,
    "title": "Boden's Black Counter",
    "theme": "Boden's Mate",
    "difficulty": "hard",
    "fen": "6k1/p3b3/1q6/4b3/8/P7/1PP5/2KR4 b - - 0 1",
    "moves": [
      "e7g5",
      "c1b1",
      "b6b2"
    ],
    "hint": "Bring the Bishop to g5+, trapping the King for Qb2#."
  },
  {
    "id": 76,
    "title": "Rook & Bishop Corner",
    "theme": "Mate in 2",
    "difficulty": "hard",
    "fen": "7k/5p2/5K2/8/8/2B5/8/6R1 w - - 0 1",
    "moves": [
      "f6f7",
      "h8h7",
      "g1h1"
    ],
    "hint": "Use Kf7 to strip Black's last flight square before Rh1#."
  },
  {
    "id": 77,
    "title": "Queen & Bishop Net",
    "theme": "Mate in 2",
    "difficulty": "hard",
    "fen": "6k1/5p2/6p1/8/3B4/8/5Q2/6K1 w - - 0 1",
    "moves": [
      "f2f6",
      "g8f8",
      "f6d8"
    ],
    "hint": "Infiltrate f6 quietly so Qd8# or Qg7# cannot both be stopped."
  },
  {
    "id": 78,
    "title": "Arabian Rook Force",
    "theme": "Arabian Mate",
    "difficulty": "hard",
    "fen": "6k1/5p2/5K2/5N2/8/8/8/3R4 w - - 0 1",
    "moves": [
      "d1h1",
      "g8f8",
      "h1h8"
    ],
    "hint": "Swing your Rook to h1, setting up an unstoppable Rh8#."
  },
  {
    "id": 79,
    "title": "Bishop & Rook Box",
    "theme": "Mate in 2",
    "difficulty": "hard",
    "fen": "6k1/5p2/5K2/8/2B5/8/8/4R3 w - - 0 1",
    "moves": [
      "e1h1",
      "g8f8",
      "h1h8"
    ],
    "hint": "Cut off the corner with Rh1 before delivering Rh8#."
  },
  {
    "id": 80,
    "title": "Black Bishop & Rook",
    "theme": "Mate in 2",
    "difficulty": "hard",
    "fen": "4r3/8/8/2b5/8/5k2/5P2/6K1 b - - 0 1",
    "moves": [
      "e8h8",
      "g1f1",
      "h8h1"
    ],
    "hint": "Swing your Rook to h8, forcing Kf1 before Rh1#."
  },
  {
    "id": 81,
    "title": "Black Anastasia Force",
    "theme": "Anastasia Mate",
    "difficulty": "hard",
    "fen": "6k1/8/2r5/8/7q/8/4n1PP/5R1K b - - 0 1",
    "moves": [
      "h4h2",
      "h1h2",
      "c6h6"
    ],
    "hint": "Sacrifice the Queen on h2, then deliver Rh6#."
  },
  {
    "id": 82,
    "title": "Black Smothered Legacy II",
    "theme": "Smothered Mate",
    "difficulty": "hard",
    "fen": "6k1/8/8/2b5/4n3/8/5qPP/R4R1K b - - 0 1",
    "moves": [
      "f2g1",
      "f1g1",
      "e4f2"
    ],
    "hint": "Sacrifice the Queen on g1 and finish with Nf2#."
  },
  {
    "id": 83,
    "title": "Anastasia Diagonal Sac",
    "theme": "Anastasia Mate",
    "difficulty": "hard",
    "fen": "5r1k/4N1pp/8/8/7Q/8/2R5/6K1 w - - 0 1",
    "moves": [
      "h4h7",
      "h8h7",
      "c2h2"
    ],
    "hint": "Sacrifice the Queen on h7, forcing Kxh7 before Rh2#."
  },
  {
    "id": 84,
    "title": "Morphy Black Corner",
    "theme": "Mate in 2",
    "difficulty": "hard",
    "fen": "6r1/8/8/8/6p1/5k2/8/7K b - - 0 1",
    "moves": [
      "f3f2",
      "h1h2",
      "g8h8"
    ],
    "hint": "Seal White's King in the corner with Kf2 before Rh8#."
  },
  {
    "id": 85,
    "title": "Corner Queen & Rook",
    "theme": "Mate in 2",
    "difficulty": "hard",
    "fen": "6k1/5p1p/6p1/8/8/5Q2/5R2/6K1 w - - 0 1",
    "moves": [
      "f3f7",
      "g8h8",
      "f7f8"
    ],
    "hint": "Strike Qxf7+ to force Kh8, then finish on f8#."
  },
  {
    "id": 86,
    "title": "X-Ray Queen Trap",
    "theme": "X-Ray Attack",
    "difficulty": "hard",
    "fen": "4r1k1/5ppp/8/2q5/8/8/2Q2PPP/4R1K1 w - - 0 1",
    "moves": [
      "e1e8",
      "c5f8",
      "e8f8"
    ],
    "hint": "Blast the back rank with Rxe8+ before picking off the Queen!"
  },
  {
    "id": 87,
    "title": "Double Pin Exploiter",
    "theme": "Deflection",
    "difficulty": "hard",
    "fen": "3r2k1/4qppp/8/8/4B3/8/4QPPP/3R2K1 w - - 0 1",
    "moves": [
      "e4h7",
      "g8h7",
      "e2e7"
    ],
    "hint": "Check on h7 to strip the Rook/Queen alignment on the d-file."
  },
  {
    "id": 88,
    "title": "Greek Gift Fork",
    "theme": "Knight Fork",
    "difficulty": "hard",
    "fen": "3r1rk1/5ppp/4n3/3N4/8/8/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d5e7",
      "g8h8",
      "d1d8"
    ],
    "hint": "Check on e7+ to win tempo and shatter Black's Rook alignment."
  },
  {
    "id": 89,
    "title": "Knight Endgame Fork",
    "theme": "Endgame Fork",
    "difficulty": "hard",
    "fen": "8/5k2/8/3N4/8/5K2/4r3/8 w - - 0 1",
    "moves": [
      "f3e2",
      "f7e8",
      "d5c7"
    ],
    "hint": "Capture the Rook with your King and keep your decisive Knight."
  },
  {
    "id": 90,
    "title": "Sacrifice & Fork",
    "theme": "Back Rank Fork",
    "difficulty": "hard",
    "fen": "2q2rk1/5ppp/8/4N3/8/8/2R2PPP/6K1 w - - 0 1",
    "moves": [
      "c2c8",
      "f8c8",
      "e5f7"
    ],
    "hint": "Sacrifice your Rook for the Queen on c8, then fork on f7."
  },
  {
    "id": 91,
    "title": "Underpromotion Save",
    "theme": "Promotion",
    "difficulty": "hard",
    "fen": "8/4P1k1/8/8/8/8/5K2/3r4 w - - 0 1",
    "moves": [
      "e7e8q",
      "g7h7",
      "e8e7"
    ],
    "hint": "Promote cleanly with check control to outrace the Rook."
  },
  {
    "id": 92,
    "title": "Endgame Promotion Trap",
    "theme": "Promotion",
    "difficulty": "hard",
    "fen": "8/5P1k/8/8/8/8/5K2/6r1 w - - 0 1",
    "moves": [
      "f7f8q",
      "g1g4",
      "f8f7"
    ],
    "hint": "Promote immediately with check so the Rook cannot stop your Queen."
  },
  {
    "id": 93,
    "title": "Black Skewer Queen",
    "theme": "Skewer",
    "difficulty": "hard",
    "fen": "6k1/5ppp/8/8/8/3q4/5PPP/R3K3 b - - 0 1",
    "moves": [
      "d3c3",
      "e1e2",
      "c3a1"
    ],
    "hint": "Check on c3 to win the undefended Rook on a1."
  },
  {
    "id": 94,
    "title": "Black Bishop Skewer",
    "theme": "Skewer",
    "difficulty": "hard",
    "fen": "6k1/5ppp/8/8/8/1b6/5PPP/3R2K1 b - - 0 1",
    "moves": [
      "b3d1",
      "f2f4",
      "f7f5"
    ],
    "hint": "Capture the pinned or undefended Rook along the open diagonal."
  },
  {
    "id": 95,
    "title": "Zwischenzug Check Rook",
    "theme": "Zwischenzug",
    "difficulty": "hard",
    "fen": "4r1k1/5ppp/8/3q4/8/2B5/3R1PPP/6K1 w - - 0 1",
    "moves": [
      "d2d5",
      "g7g6",
      "f2f4"
    ],
    "hint": "Capture Black's Queen cleanly using your Rook battery."
  },
  {
    "id": 96,
    "title": "Pawn Promotion Endgame",
    "theme": "Endgame Study",
    "difficulty": "hard",
    "fen": "8/2P5/4k3/8/8/3K4/8/8 w - - 0 1",
    "moves": [
      "c7c8q",
      "e6e7",
      "c8c7"
    ],
    "hint": "Promote your c-pawn immediately to claim a winning Queen endgame."
  },
  {
    "id": 97,
    "title": "Skewer King & Knight",
    "theme": "Skewer",
    "difficulty": "hard",
    "fen": "4n3/8/4k3/8/8/8/8/R5K1 w - - 0 1",
    "moves": [
      "a1e1",
      "e6d7",
      "e1e8"
    ],
    "hint": "Check along the e-file to skewer the King and Knight."
  },
  {
    "id": 98,
    "title": "Underpromotion Check Win",
    "theme": "Promotion",
    "difficulty": "hard",
    "fen": "8/3P4/3k4/8/8/8/5K2/2r5 w - - 0 1",
    "moves": [
      "d7d8q",
      "d6c6",
      "d8d4"
    ],
    "hint": "Promote with check on d8 to escape the Rook's ambush."
  },
  {
    "id": 99,
    "title": "Rook Skewer Queen & R",
    "theme": "Skewer",
    "difficulty": "hard",
    "fen": "q3r1k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
    "moves": [
      "a1a8",
      "e8a8",
      "f2f4"
    ],
    "hint": "Skewer Queen and Rook along the 8th rank with Ra8."
  },
  {
    "id": 100,
    "title": "Black Fork King & Queen",
    "theme": "Knight Fork",
    "difficulty": "hard",
    "fen": "6k1/5ppp/8/8/4n3/2Q5/5PPP/5K2 b - - 0 1",
    "moves": [
      "e4c3",
      "f2f4",
      "f7f5"
    ],
    "hint": "Snatch the hanging Queen with your Knight and stay ahead a full piece."
  }
];
