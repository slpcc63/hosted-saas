// Starting example for a new business: a coffee shop's day shift, adapted from the owner's own
// closing checklist (Dec 2026). Loaded only when a business asks for it and has no shifts yet;
// every line can be edited or removed afterwards. 86 items.
import type { ItemKind, LocalTime, Weekday } from "./model.ts";

export type ExampleItem = { title: string; kind: ItemKind; weekdays: Weekday[] | null };
export type ExampleSection = { name: string; opensAt: LocalTime | null; items: ExampleItem[] };
export type ExampleShift = { name: string; startsAt: LocalTime; endsAt: LocalTime; sections: ExampleSection[] };

export const coffeeShopExample: ExampleShift = {
  name: "Day shift",
  startsAt: "11:00",
  endsAt: "18:00",
  sections: [
    {
      "name": "Throughout the shift",
      "opensAt": null,
      "items": [
        {
          "title": "Coffee & Candy: Keep the coffee station clean and organized",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Coffee & Candy: Clean, refill, or put away empty jars as needed",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Keep espresso beans stocked",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Keep counters clean and organized",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Wipe steam wands after each use",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Clean coffee grounds as they accumulate",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Return milk to refrigeration",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Refill whipped cream as needed",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Register / Dish / Drip Coffee: Keep dishes caught up",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Register / Dish / Drip Coffee: Rinse milk pitchers after use",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Register / Dish / Drip Coffee: Empty knock box as it fills",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Bakery Case: Keep the pastry case clean, organized, attractive, and stocked throughout the shift",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Bagel Station: Keep station neat and organized",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Bagel Station: Clean work surfaces after rushes or when needed",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Lobby: Clean lobby tables regularly throughout the shift",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Lobby: Bring dishes from the bus tub inside whenever returning from the lobby or patio",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Alley: Take trash out when cans become more than half full",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Alley: Sort recycling properly",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Patio: Wipe tables after guests leave or after rushes",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Condiment Cabinet: Keep the condiment cabinet clean",
          "kind": "guidance",
          "weekdays": null
        },
        {
          "title": "Condiment Cabinet: Keep the sugar shaker, napkins, and sugars stocked throughout the shift",
          "kind": "guidance",
          "weekdays": null
        }
      ]
    },
    {
      "name": "12:00 PM · Early shift",
      "opensAt": "12:00",
      "items": [
        {
          "title": "Coffee & Candy: Stamp coffee bags as needed to maintain at least two dozen each of large and small bags",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Coffee & Candy: Stamp mini cups as needed to maintain at least two dozen",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Register / Dish / Drip Coffee: Fill cold brew pitchers. Check brew dates and pull coffee bags, discard expired cold brew, and/or start a new batch as needed",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bakery Case: Tidy and organize pastry case",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bakery Case: Wrap any cookies or other bakery items received that day",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bagel Station: Refill cream cheese, peanut butter, and jelly portions to a maximum of two each. Date the bottom of each cream cheese cup with the expiration date (2 weeks from preparation)",
          "kind": "task",
          "weekdays": null
        }
      ]
    },
    {
      "name": "3:00 PM · Pre-close",
      "opensAt": "15:00",
      "items": [
        {
          "title": "Register / Dish / Drip Coffee: Brew final batch of drip coffee",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Register / Dish / Drip Coffee: Clean drip coffee brewer after the final brew",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bakery Case: Consolidate fresh-baked sweets to one side, if possible, clean the empty side of the pastry case, and replace it with wrapped goods (breads, etc.)",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Restroom: Clean restroom and restock paper towels and toilet paper",
          "kind": "task",
          "weekdays": null
        }
      ]
    },
    {
      "name": "4:00 PM · Closing prep",
      "opensAt": "16:00",
      "items": [
        {
          "title": "Coffee & Candy: Clean coffee grinders",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Restock espresso beans",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Restock mocha powder and white chocolate",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Restock cups, Java Jackets, and lids",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Register / Dish / Drip Coffee: Dump remaining flavored coffee and FTO medium roast, wash those airpots, and place them on the drip station",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bakery Case: Record leftover pastries and do Too Good To Go",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bagel Station: Clean microwave",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bagel Station: Clean toaster",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Lobby: Bring water pitcher to dish area",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Lobby: Bring lobby trash inside (currently 4:30 PM)",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Lobby: Bring lobby bus tub inside (currently 4:30 PM)",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Condiment Cabinet: Wash spoon cup and spoons",
          "kind": "task",
          "weekdays": null
        }
      ]
    },
    {
      "name": "5:00 PM · Final close",
      "opensAt": "17:00",
      "items": [
        {
          "title": "Espresso Bar: Clean and backflush espresso machine",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Remove drip tray for washing",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Clean espresso machine cabinet",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Reassemble espresso machine",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Espresso Bar: Empty drain bucket",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Register / Dish / Drip Coffee: Wash dishes",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Register / Dish / Drip Coffee: Wash remaining airpots",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Register / Dish / Drip Coffee: Count register",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bakery Case: Clean remaining side of pastry case",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bakery Case: Wash pastry tongs",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bakery Case: Place pastry boxes on patio table inside lobby",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Bagel Station: Wash cutting board, knives, and utensils",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Lobby: Flip open sign and lock front door",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Lobby: Sweep and mop lobby",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Lobby: Put chairs on tables",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Lobby: Clean front door glass",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Alley: Take out trash",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Alley: Sort recycling",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Patio: Wipe patio tables",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Patio: Bring patio tables inside",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Patio: Bring patio chairs inside",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Patio: Bring patio carts inside",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Patio: Sweep patio",
          "kind": "task",
          "weekdays": null
        },
        {
          "title": "Condiment Cabinet: Clean and restock condiment cabinet",
          "kind": "task",
          "weekdays": null
        }
      ]
    },
    {
      "name": "Day-specific jobs",
      "opensAt": null,
      "items": [
        {
          "title": "Coffee & Candy: Bag candy and fill canisters",
          "kind": "task",
          "weekdays": [
            1
          ]
        },
        {
          "title": "Coffee & Candy: Vacuum coffee bins",
          "kind": "task",
          "weekdays": [
            1
          ]
        },
        {
          "title": "Coffee & Candy: Bag candy and refill jars that are less than half full",
          "kind": "task",
          "weekdays": [
            4
          ]
        },
        {
          "title": "Coffee & Candy: Rotate candy supply, clean jars and counter, vacuum sugar, and wash jars as needed",
          "kind": "task",
          "weekdays": [
            4
          ]
        },
        {
          "title": "Coffee & Candy: Clean shelves and bins in the cookie and candy areas",
          "kind": "task",
          "weekdays": [
            4
          ]
        },
        {
          "title": "Coffee & Candy: Pull everything from the floor along the west wall, then sweep and vacuum",
          "kind": "task",
          "weekdays": [
            5
          ]
        },
        {
          "title": "Coffee & Candy: Assemble coffee boxes until five or six are ready to go",
          "kind": "task",
          "weekdays": [
            5
          ]
        },
        {
          "title": "Espresso Bar: Empty the espresso machine cabinet, clean the doors, sides, top, and interior shelves, then replace all items",
          "kind": "task",
          "weekdays": [
            1
          ]
        },
        {
          "title": "Espresso Bar: Clean refrigerators, check dates, and wipe interior sides",
          "kind": "task",
          "weekdays": [
            2
          ]
        },
        {
          "title": "Register / Dish / Drip Coffee: Clean sink and backsplash with Bar Keepers Friend",
          "kind": "task",
          "weekdays": [
            6
          ]
        },
        {
          "title": "Bakery Case: Wipe down all tea canisters behind the bakery case",
          "kind": "task",
          "weekdays": [
            0
          ]
        },
        {
          "title": "Bagel Station: Remove all items from the bagel station shelf and counter, clean all surfaces, and replace all items",
          "kind": "task",
          "weekdays": [
            0
          ]
        },
        {
          "title": "Lobby: Refold and restock T-shirts and hoodies",
          "kind": "task",
          "weekdays": [
            2
          ]
        },
        {
          "title": "Alley: Put out green compost bins",
          "kind": "task",
          "weekdays": [
            0
          ]
        },
        {
          "title": "Alley: Put out green compost bins",
          "kind": "task",
          "weekdays": [
            2
          ]
        },
        {
          "title": "Alley: Put out black trash bins",
          "kind": "task",
          "weekdays": [
            2
          ]
        },
        {
          "title": "Alley: Put out green compost bins",
          "kind": "task",
          "weekdays": [
            4
          ]
        },
        {
          "title": "Alley: Sweep alley",
          "kind": "task",
          "weekdays": [
            4
          ]
        },
        {
          "title": "Restroom: Sweep and mop restroom",
          "kind": "task",
          "weekdays": [
            4
          ]
        }
      ]
    }
  ]
};
