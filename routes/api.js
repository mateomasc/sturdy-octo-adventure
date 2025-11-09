'use strict';

const mongoose = require('mongoose');
const Stock = require('../models/Stock');
const crypto = require('crypto');

// Connect to MongoDB Atlas
mongoose.connect(process.env.DB);

// Function to hash IP addresses for anonymization
function hashIP(ip) {
  return crypto.createHash('sha256').update(ip).digest('hex');
}

// Function to fetch stock price from the proxy API
async function getStockPrice(stock) {
  const response = await fetch(`https://stock-price-checker-proxy.freecodecamp.rocks/v1/stock/${stock}/quote`);
  const data = await response.json();
  return data;
}

module.exports = function (app) {

  app.route('/api/stock-prices')
    .get(async function (req, res){
      try {
        const { stock, like } = req.query;
        
        // Get client IP
        const ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress;
        const hashedIP = hashIP(ip);
        
        if (!stock) {
          return res.json({ error: 'stock parameter required' });
        }
        
        // Check if we're comparing two stocks
        const stockArray = Array.isArray(stock) ? stock : [stock];
        
        if (stockArray.length === 1) {
          // Single stock
          const stockSymbol = stockArray[0].toUpperCase();
          
          // Get stock price
          const stockData = await getStockPrice(stockSymbol);
          
          if (!stockData || stockData === 'Unknown symbol') {
            return res.json({ error: 'Invalid stock symbol' });
          }
          
          // Find or create stock in database
          let stockDoc = await Stock.findOne({ stock: stockSymbol });
          
          if (!stockDoc) {
            stockDoc = new Stock({ stock: stockSymbol, likes: [] });
          }
          
          // Handle like
          if (like === 'true') {
            if (!stockDoc.likes.includes(hashedIP)) {
              stockDoc.likes.push(hashedIP);
              await stockDoc.save();
            }
          }
          
          res.json({
            stockData: {
              stock: stockSymbol,
              price: stockData.latestPrice,
              likes: stockDoc.likes.length
            }
          });
          
        } else if (stockArray.length === 2) {
          // Two stocks comparison
          const stock1Symbol = stockArray[0].toUpperCase();
          const stock2Symbol = stockArray[1].toUpperCase();
          
          // Get both stock prices
          const [stockData1, stockData2] = await Promise.all([
            getStockPrice(stock1Symbol),
            getStockPrice(stock2Symbol)
          ]);
          
          if (!stockData1 || stockData1 === 'Unknown symbol' || !stockData2 || stockData2 === 'Unknown symbol') {
            return res.json({ error: 'Invalid stock symbol' });
          }
          
          // Find or create both stocks in database
          let stockDoc1 = await Stock.findOne({ stock: stock1Symbol });
          let stockDoc2 = await Stock.findOne({ stock: stock2Symbol });
          
          if (!stockDoc1) {
            stockDoc1 = new Stock({ stock: stock1Symbol, likes: [] });
          }
          if (!stockDoc2) {
            stockDoc2 = new Stock({ stock: stock2Symbol, likes: [] });
          }
          
          // Handle likes for both stocks
          if (like === 'true') {
            if (!stockDoc1.likes.includes(hashedIP)) {
              stockDoc1.likes.push(hashedIP);
            }
            if (!stockDoc2.likes.includes(hashedIP)) {
              stockDoc2.likes.push(hashedIP);
            }
            await Promise.all([stockDoc1.save(), stockDoc2.save()]);
          }
          
          // Calculate relative likes
          const likes1 = stockDoc1.likes.length;
          const likes2 = stockDoc2.likes.length;
          
          res.json({
            stockData: [
              {
                stock: stock1Symbol,
                price: stockData1.latestPrice,
                rel_likes: likes1 - likes2
              },
              {
                stock: stock2Symbol,
                price: stockData2.latestPrice,
                rel_likes: likes2 - likes1
              }
            ]
          });
        }
        
      } catch (error) {
        console.error(error);
        res.json({ error: 'Error processing request' });
      }
    });
    
};
