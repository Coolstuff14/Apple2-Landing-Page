// The games' rules + AI by kind. Pure modules: shared by the page, the worker and the node tests.
import checkers from './checkers.js';
import four from './four.js';
import chess from './chess.js';
import backgammon from './backgammon.js';

export const GAMES = { checkers, four, chess, backgammon };
export const ORDER = ['checkers', 'four', 'chess', 'backgammon'].filter((k) => GAMES[k]);
