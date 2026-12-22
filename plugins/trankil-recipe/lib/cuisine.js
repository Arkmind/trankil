import { fold } from "../_kit/kit.js";

const CULINARY = new Set(
  `gateau tarte tartelette quiche crepe galette gaufre pancake pain brioche viennoiserie croissant cookie biscuit sable madeleine
  financier macaron meringue mousse creme flan clafoutis crumble cake muffin cupcake brownie fondant moelleux tiramisu charlotte
  bavarois entremet buche beignet churro chouquette eclair profiterole chou pate sauce mayonnaise bechamel vinaigrette ketchup
  pesto chantilly ganache caramel confiture compote coulis sirop glace sorbet yaourt yogourt soupe potage veloute bouillon gaspacho
  salade taboule houmous guacamole omelette oeuf frite puree gratin lasagne risotto paella couscous tajine tagine curry chili pizza
  burger hamburger sandwich croque tourte feuillete terrine rillette blanquette bourguignon ratatouille choucroute cassoulet
  tartiflette raclette fondue hachi parmentier spaghetti carbonara bolognaise gnocchi ravioli nouille riz sushi maki nem wok ramen
  dahl falafel kebab steak roti poulet boeuf porc veau agneau canard dinde lapin saumon thon cabillaud poisson crevette moule
  coquille legume poireau carotte courgette aubergine tomate patate champignon epinard brocoli haricot lentille potiron butternut
  courge oignon pomme poire banane fraise framboise citron chocolat vanille noix amande noisette miel beurre lait fromage
  jambon lardon chorizo saucisse smoothie milkshake cocktail sangria mojito punch limonade cidre levain flamiche pissaladiere
  socca panisse aioli rouille bouillabaisse brandade gougere cannele kouign financier calisson nougat praline truffe fudge
  marmelade gelee chutney ketchup tapenade caviar hummus falafel quinoa boulgour semoule polenta tortilla taco burrito fajita
  enchilada nachos quesadilla dumpling gyoza bao bibimbap pho samoussa samosa naan chapati pita focaccia ciabatta bagel
  donut doughnut cheesecake strudel babka kugelhopf kouglof baba savarin religieuse millefeuille
  fraisier framboisier tatin bretzel pretzel granola muesli porridge bircher pudding vinaigre marinade
  brochette barbecue plancha papillote cocotte mijote roulade paupiette escalope nugget pane tempura beignets
  bread cake pie cookie pancake waffle muffin brownie soup salad sauce pasta pizza curry stew roast chicken beef pork noodle dough
  toast rice egg omelet lasagna salmon fish turkey ham bacon potato potatoes tomatoes fries smoothie jam jelly icing frosting gravy
  dressing mayo cheese butter yogurt lemonade tea coffee latte margarita kombucha sourdough biscuit scone meatball meatloaf tart
  custard souffle cornbread brisket rib wing salsa broth stock lamb duck shrimp prawn tuna cod lentil bean chickpea oat oatmeal
  icecream sorbet gelato candy toffee marshmallow pastry crust batter syrup`
    .split(/\s+/)
    .filter(Boolean),
);
const PHRASES = /\b(?:pot au feu|ile flottante|pain perdu|panna cotta|paris brest)\b/;
const NOT_FOOD =
  /\b(?:pate (?:a (?:modeler|sel|papier)|thermique)|slime|savon|bougies?|cremes? (?:solaire|hydratante|pour (?:le|les|la) (?:visage|mains|corps|peau|cheveux))|cosmetiques?|shampo\w*|masques?|lessive|karite|corporel(?:le)?|molotov|cheveux|visage)\b/;

const _singular = (word) => (word.length > 3 ? word.replace(/(?:s|x)$/, "") : word);

export const isCulinary = (dish) => {
  const text = fold(dish).replace(/[-']/g, " ");
  if (NOT_FOOD.test(text)) return false;
  if (PHRASES.test(text)) return true;
  return text.split(/[^a-z]+/).some((word) => word && (CULINARY.has(word) || CULINARY.has(_singular(word))));
};
