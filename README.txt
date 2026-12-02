HAFIZ BOOK DEPO - Udhaar Management System

LOCAL PAR CHALANE KA TAREEQA
1. Node.js (LTS) aur MongoDB Community Server install karein.
2. .env.example ko copy karke .env banayein aur values bharein.
3. npm install
4. npm start
5. Browser: http://localhost:3000

VERCEL PAR DEPLOY KARNE KA TAREEQA
1. MongoDB Atlas par free cluster banayein, Database User banayein,
   Network Access mein 0.0.0.0/0 allow karein.
2. Connection string copy karein (aakhir mein /hafiz_book_depo likhein).
3. Purana local data chahiye to:
     mongodump --db hafiz_book_depo
     mongorestore --uri "ATLAS_URI" dump/
4. Code GitHub par push karein.
5. vercel.com/new par repo import karein (Express khud detect hota hai).
6. Settings > Environment Variables mein ye 3 add karein:
     MONGO_URI          (Atlas wala)
     JWT_SECRET         (kam az kam 32 characters)
     INITIAL_LOCK_CODE  (6 se 12 digits, sirf pehli dafa kaam aata hai)
7. Deploy dabayein.

PIN RESET: apne computer par .env mein Atlas wala MONGO_URI rakhein,
phir:  node resetPin.js 123456
