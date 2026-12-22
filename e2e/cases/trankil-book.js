const CASES = [
  { q: "le petit prince livre", kind: "book", has: ["Le Petit Prince", "Antoine de Saint-Exupéry", "1943", "Trouver en bibliothèque"], not: ["Find in a library"] },
  { q: "the hobbit book", kind: "book", has: ["The Hobbit", "Tolkien", "1937", "Find a library"] },
  { name: "a title followed by its author", q: "1984 george orwell", kind: "book", has: ["1984", "George Orwell"] },
  { name: "a year-like title with a book word", q: "1984 livre", kind: "book", has: ["Orwell", "1984"] },
  { q: "dune roman", kind: "book", has: ["Dune", "Frank Herbert", "1965", "Science-fiction"] },
  { q: "l'étranger d'albert camus", kind: "book", has: ["Camus", "1942"] },
  { name: "title de author: that author's book, answered in French", q: "les misérables de victor hugo", kind: "book", has: ["Misérables", "Victor Hugo", "1862", "Trouver en bibliothèque"], not: ["Find a library"] },
  { q: "qui a écrit l'étranger", kind: "book", has: ["Camus"] },
  { q: "résumé de madame bovary", kind: "book", has: ["Madame Bovary", "Flaubert"] },
  { q: "harry potter à l'école des sorciers livre", kind: "book", has: ["Harry Potter", "Rowling"] },
  { q: "l'étranger camus", kind: "book", has: ["Camus"] },
  { q: "pride and prejudice novel", kind: "book", has: ["Pride and Prejudice", "Jane Austen", "1813"] },
  { q: "livre de cuisine", none: "book" },
  { q: "livre de poche", none: "book" },
  { q: "roman policier", none: "book" },
  { q: "meilleurs livres 2025", none: "book" },
  { q: "livre", none: "book" },
];

export default CASES.map((test) => ({ allow: [/trankil-maps\/has/], ...test }));
