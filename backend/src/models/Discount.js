const { DataTypes } = require('sequelize');
const sequelize = require('../db');

const Discount = sequelize.define('Discount', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  code: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  type: {
    type: DataTypes.STRING,
    defaultValue: 'Percentage (%)'
  },
  value: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false
  },
  min_purchase: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0.00
  },
  expiry_date: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  max_uses: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  uses: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  note: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  branchId: {
    type: DataTypes.INTEGER,
    allowNull: true
  }
}, {
  tableName: 'discounts'
});

module.exports = Discount;
