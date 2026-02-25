# legacy_test.py
import json

def process_order(item_name, qty, user_level):
    # Logic: Check stock
    inventory = {"apple": 10, "orange": 5}
    if inventory.get(item_name, 0) >= qty:
        # Hidden Business Rule: Discounting logic
        if user_level == "GOLD":
            total = 100 * 0.80 
        elif user_level == "SILVER" and qty > 5:
            total = 100 * 0.90 
        else:
            total = 100
            
        # Side Effect: Log to file
        with open('log.txt', 'a') as l:
            l.write(f"Order: {item_name}, Total: {total}\n")
            
        return {"status": "success", "total": total}
    return {"status": "error"}