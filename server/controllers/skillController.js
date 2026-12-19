const User = require('../models/User');
const literal = value => new RegExp(String(value).trim().slice(0,80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const SkillListing = require('../models/SkillListing');

exports.createListing = async (req, res) => {
  try {
    const { title, description, category, skillName, proficiencyWanted } = req.body;
    const listing = await SkillListing.create({
      title, description, category, skillName,
      proficiencyWanted: proficiencyWanted || 'Beginner',
      postedBy: req.user.id,
    });
    res.status(201).json(listing);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};


exports.getAllListings = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
    const offset = (page - 1) * limit;
    const { category, skill } = req.query;

    let query = { isActive: true };
    if (category) query.category = String(category);
    if (skill) query.skillName = literal(skill);
    if (req.query.proficiencyWanted) query.proficiencyWanted = String(req.query.proficiencyWanted);
    if (req.query.postedBy) query.postedBy = String(req.query.postedBy);
    if (req.query.learn) {
      const owners = await User.find({'skillsOffered.name': literal(req.query.learn)}).distinct('_id');
      query.postedBy = { $in: owners.filter(id => !req.query.postedBy || String(id) === req.query.postedBy) };
    }

    const listings = await SkillListing.find(query)
      .skip(offset)
      .limit(limit)
      .populate('postedBy', 'name avatar location rating skillsOffered')
      .sort('-createdAt');

    res.status(200).json(listings);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

exports.getListingById = async (req, res) => {
  try {
    const listing = await SkillListing.findById(req.params.id)
      .populate('postedBy', 'name avatar location rating skillsOffered');
    if (!listing) return res.status(404).json({ message: 'Listing not found' });
    if(!listing.postedBy) return res.sendStatus(404);
    const Session = require('mongoose').model('Session');
    const endorsed = await Session.aggregate([
      {$match:{status:'complete',members:listing.postedBy._id}},
      {$unwind:'$reviews'},
      {$match:{'reviews.recipient':listing.postedBy._id,'reviews.skill':{$type:'string'}}},
      {$group:{_id:'$reviews.skill'}}
    ]);
    res.json({...listing.toObject(),endorsements:endorsed.map(e=>e._id)});
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

exports.updateListing = async (req, res) => {
  try {
    const listing = await SkillListing.findById(req.params.id);
    if (!listing) return res.status(404).json({ message: 'Listing not found' });

    if (listing.postedBy.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to update this listing' });
    }

    const { title, description, category, skillName, isActive } = req.body;

    const updatedListing = await SkillListing.findByIdAndUpdate(
      req.params.id,
      { title, description, category, skillName, isActive },
      { new: true, runValidators: true }
    ).populate('postedBy', 'name avatar location rating skillsOffered');

    res.status(200).json(updatedListing);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

exports.deleteListing = async (req, res) => {
  try {
    const listing = await SkillListing.findById(req.params.id);
    if (!listing) return res.status(404).json({ message: 'Listing not found' });

    if (listing.postedBy.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to delete this listing' });
    }

    await SkillListing.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: 'Listing deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};