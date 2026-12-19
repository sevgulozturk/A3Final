// Sample library: the 8 classics from the Figma mockup.
// Loaded on demand from the empty state (signed-in users only).
import { newKey, saveRecord } from "./firebase.js";

const PUBLISHERS = [
  { key: "penguin", name: "Penguin Classics", url: "https://www.penguinrandomhouse.com", logo: "" },
  { key: "puffin", name: "Puffin Books", url: "https://www.penguinrandomhouse.com", logo: "" },
];

const BOOKS = [
  {
    title: "Anna Karenina",
    author: "Leo Tolstoy",
    publication_year: 1878,
    cover: "images/covers/anna-karenina.jpg",
    isbn: "9780143035008",
    rating: 5,
    favorite: true,
    publisher: "penguin",
    description:
      "In Leo Tolstoy’s Anna Karenina, an unhappily married Russian aristocrat named Anna abandons her cold husband and high-society status for a passionate affair with Count Vronsky. Ostracized by society and consumed by jealousy and isolation, she tragically takes her own life by throwing herself under a train. Alongside her downfall runs the contrasting story of Konstantin Levin, a thoughtful landowner who marries Kitty and finds lasting peace through family life and rural simplicity.",
  },
  {
    title: "Emma",
    author: "Jane Austen",
    publication_year: 1815,
    cover: "images/covers/emma.jpg",
    isbn: "9780141439587",
    rating: 4,
    favorite: false,
    publisher: "penguin",
    description:
      "In Jane Austen’s Emma, a wealthy, overconfident young woman named Emma Woodhouse vows never to marry but insists on playing matchmaker in her English village. After her meddling in the love life of her naive friend Harriet Smith causes a series of romantic misunderstandings, Harriet’s sudden crush on Emma’s longtime friend and critic, Mr. Knightley, jolts Emma into realizing she loves him herself. Learning humility from her mistakes, Emma reconciles with Harriet (who marries the farmer she originally rejected) and ends up happily engaged to Mr. Knightley.",
  },
  {
    title: "Frankenstein",
    author: "Mary Shelley",
    publication_year: 1818,
    cover: "images/covers/frankenstein.jpg",
    isbn: "9780141439471",
    rating: 4,
    favorite: false,
    publisher: "penguin",
    description:
      "In Mary Shelley’s Frankenstein, an ambitious young scientist named Victor Frankenstein assembles and brings to life a grotesque, sentient creature, only to flee in horror the moment it opens its eyes. Abandoned and rejected by society for his terrifying appearance, the intelligent Creature turns to vengeance, murdering Victor’s loved ones one by one after Victor refuses to build him a mate. Consumed by guilt and rage, Victor chases the Creature to the freezing Arctic, where he dies of exhaustion, leaving the grieving Creature to mourn his creator and disappear into the icy wilderness.",
  },
  {
    title: "Jane Eyre",
    author: "Charlotte Brontë",
    publication_year: 1847,
    cover: "images/covers/jane-eyre.jpg",
    isbn: "9780141441146",
    rating: 5,
    favorite: true,
    publisher: "penguin",
    description:
      "In Charlotte Brontë’s Jane Eyre, an orphaned and mistreated girl grows up to become an independent, strong-willed governess at Thornfield Hall. There, she falls in love with her brooding employer, Mr. Rochester, and agrees to marry him, only to discover at the altar that he is already married to Bertha Mason, a mentally ill woman locked in the attic. Refusing to compromise her self-respect by becoming his mistress, Jane flees, eventually finding refuge with kind relatives and inheriting a fortune. When she finally returns to Thornfield to find it burned down, Bertha dead, and Rochester blinded and humbled, Jane marries him on equal footing.",
  },
  {
    title: "Little Women",
    author: "Louisa May Alcott",
    publication_year: 1868,
    cover: "images/covers/little-women.jpg",
    isbn: "9780147514011",
    rating: 4.5,
    favorite: false,
    publisher: "puffin",
    description:
      "In Louisa May Alcott’s Little Women, four spirited sisters—responsible Meg, fiery and literary Jo, gentle Beth, and vain, artistic Amy—come of age in Civil War–era Massachusetts while their father is away serving as a chaplain. Navigating poverty, personal flaws, and first loves, each sister chases her own version of happiness, alongside their wealthy neighbor Laurie. Though the family faces heartbreak with Beth’s untimely death, Meg marries for love, Amy matures into a poised artist and marries Laurie, and Jo overcomes her fear of change by turning her family’s life into a beloved novel and finding happiness with Professor Bhaer.",
  },
  {
    title: "Persuasion",
    author: "Jane Austen",
    publication_year: 1817,
    cover: "images/covers/persuasion.jpg",
    isbn: "9780141439686",
    rating: 5,
    favorite: false,
    publisher: "penguin",
    description:
      "In Jane Austen’s Persuasion, 27-year-old Anne Elliot regrets having broken off her engagement eight years earlier to Captain Frederick Wentworth after being persuaded by her snobbish family and mentor that he lacked wealth and status. Now older, wiser, and forced to rent out her vain father’s estate, Anne crosses paths with Wentworth again—who has returned from the Napoleonic Wars wealthy, decorated, and still bitter over her rejection. Through quiet observation and a series of social encounters in Bath, Wentworth gradually sees Anne’s enduring constancy and grace, leading him to write her a passionate love letter and give the pair a second chance at happiness.",
  },
  {
    title: "Pride and Prejudice",
    author: "Jane Austen",
    publication_year: 1813,
    cover: "images/covers/pride-and-prejudice.jpg",
    isbn: "9780141439518",
    rating: 5,
    favorite: false,
    publisher: "penguin",
    description:
      "In Jane Austen’s Pride and Prejudice, the sharp-witted, independent Elizabeth Bennet clashes with the wealthy, seemingly arrogant Mr. Darcy when their families’ paths cross in Regency-era England. Blinded by her own prejudice and Darcy’s wounded pride, and misled by the charming, deceitful George Wickham, Elizabeth initially rejects Darcy’s insulting marriage proposal. However, after Darcy explains his past actions and secretly rescues Elizabeth’s reckless younger sister from a scandalous elopement, both overcome their flaws, recognize each other’s true worth, and happily fall in love.",
  },
  {
    title: "Wuthering Heights",
    author: "Emily Brontë",
    publication_year: 1847,
    cover: "images/covers/wuthering-heights.jpg",
    isbn: "9780141439556",
    rating: 3.5,
    favorite: false,
    publisher: "penguin",
    description:
      "In Emily Brontë’s Wuthering Heights, a wealthy Yorkshire gentleman brings home a brooding orphan named Heathcliff, who grows up sharing a fierce, obsessive bond with the family’s willful daughter, Catherine Earnshaw. When Catherine chooses to marry the refined, wealthy Edgar Linton instead of Heathcliff, a devastated Heathcliff vanishes, returning years later rich and bent on ruthless revenge against both families. His cruelty spans two generations and even outlives Catherine’s tragic death, until Heathcliff, haunted by her ghost and exhausted by hatred, dies alone, finally freeing the surviving younger generation to find peace and love.",
  },
];

/** Write the sample publishers first, then the books that point at them. */
export async function loadSampleLibrary() {
  const publisherIds = {};
  for (const { key, ...publisher } of PUBLISHERS) {
    const id = newKey("publishers");
    publisherIds[key] = id;
    await saveRecord("publishers", id, publisher);
  }
  for (const { publisher, ...book } of BOOKS) {
    const id = newKey("books");
    await saveRecord("books", id, {
      ...book,
      url: `https://openlibrary.org/isbn/${book.isbn}`,
      publisher_id: publisherIds[publisher],
    });
  }
}
