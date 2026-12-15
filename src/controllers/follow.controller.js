const mongoose = require('mongoose');
const Follow = require('../models/UserFollow');
const User = require('../models/User');
const Track = require('../models/Track');
const { enrichTracks } = require('../services/track-response.service');
const publicName = require('../services/public-name');
const { pagination } = require('../validators/profile.validator');
const wrap = handler => async (req, res, next) => {
  res.set('Cache-Control','no-store');
  try {
    if(req.params.userId && !/^[a-f0-9]{24}$/i.test(req.params.userId)) return res.status(400).json({message:'Use a valid profile ID.'});
    if(req.params.userId && !await User.exists({_id:req.params.userId}))return res.status(404).json({message:'Profile not found.'});
    return await handler(req,res);
  } catch(error){return next(error);}
};
const id = value => new mongoose.Types.ObjectId(String(value));
const edge = req => String(req.user._id)+':'+req.params.userId.toLowerCase();
async function summary(req){
  const userId=id(req.params.userId);
  const [followers,following,membership]=await Promise.all([
    Follow.countDocuments({followingId:userId}).exec(),Follow.countDocuments({followerId:userId}).exec(),
    req.user?Follow.exists({_id:edge(req)}):null,
  ]);
  return {followers,following,isFollowing:Boolean(membership)};
}
const social=wrap(async(req,res)=>{
  if(Object.keys(req.query).length)return res.status(400).json({message:'Social summary accepts no query parameters.'});
  return res.json({data:await summary(req)});
});
const change=wrap(async(req,res)=>{
  if(Object.keys(req.query).length || (req.body && (Array.isArray(req.body) || typeof req.body!=='object' || Object.keys(req.body).length)))return res.status(400).json({message:'Follow accepts no body or query parameters.'});
  if(String(req.user._id)===req.params.userId.toLowerCase())return res.status(400).json({message:'You cannot follow yourself.'});
  const _id=edge(req);
  if(req.method==='DELETE')await Follow.deleteOne({_id}).exec();
  else {
    try{await Follow.updateOne({_id},{$setOnInsert:{followerId:req.user._id,followingId:id(req.params.userId)}},{upsert:true,runValidators:true}).exec();}
    catch(error){if(!(error.code===11000 && error.keyPattern?._id===1 && error.keyValue?._id===_id))throw error;}
  }
  return res.json({data:await summary(req)});
});
const people=wrap(async(req,res)=>{
  const page=pagination(req.query);if(page.error)return res.status(400).json({message:page.error});
  const incoming=req.path.endsWith('/followers'),owner=id(req.params.userId);
  const rows=await Follow.aggregate([
    {$match:incoming?{followingId:owner}:{followerId:owner}},
    {$lookup:{from:User.collection.name,localField:incoming?'followerId':'followingId',foreignField:'_id',as:'person'}},
    {$unwind:'$person'},{$sort:{createdAt:-1,_id:-1}},
    {$facet:{data:[{$skip:(page.page-1)*page.limit},{$limit:page.limit},{$replaceRoot:{newRoot:'$person'}},{$project:{_id:1,username:1,displayName:1,avatarUrl:1}}],total:[{$count:'value'}]}},
  ]).exec();
  const total=rows[0]?.total[0]?.value??0;
  return res.json({data:(rows[0]?.data??[]).map(u=>({_id:String(u._id),username:u.username,displayName:publicName(u),avatarUrl:u.avatarUrl??null})),pagination:{...page,total,totalPages:Math.ceil(total/page.limit)}});
});
const feed=wrap(async(req,res)=>{
  const page=pagination(req.query);if(page.error)return res.status(400).json({message:page.error});
  const ids=await Follow.distinct('followingId',{followerId:req.user._id}).exec();
  const filter={artistId:{$in:ids},isPublic:true};
  // A single snapshot/facet uses exactly the same public-only filter for rows and total.
  const [result]=await Track.aggregate([{$match:filter},{$sort:{createdAt:-1,_id:-1}},{$facet:{data:[{$skip:(page.page-1)*page.limit},{$limit:page.limit}],total:[{$count:'value'}]}}]).exec();
  const total=result?.total[0]?.value??0,tracks=(result?.data??[]).map(row=>Track.hydrate(row));
  return res.json({data:await enrichTracks(tracks,req.user._id),pagination:{...page,total,totalPages:Math.ceil(total/page.limit)}});
});
module.exports={social,change,people,feed};
