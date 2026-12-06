import React,{useEffect,useState} from 'react';
import {SafeAreaView,Platform,StatusBar,Modal,Linking,View,Text,TextInput,TouchableOpacity,ScrollView,Alert,StyleSheet,Switch,useColorScheme} from 'react-native';
import {onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut} from 'firebase/auth';
import {collection,doc,setDoc,updateDoc,onSnapshot,query,where,addDoc,serverTimestamp} from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {WebView} from 'react-native-webview';
import {auth,db} from './firebase';
import MapPicker from './MapPicker';
import ProductPhoto from './ProductPhoto';
import {configurePushDisplay,getPushToken} from './push';
const themeKey='aquamarket.theme';
const pinAddress=({latitude,longitude})=>`Map pin: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
const base=(process.env.EXPO_PUBLIC_API_BASE||'').replace(/\/$/,'');
async function api(action,fields){if(!base)throw Error('Configure EXPO_PUBLIC_API_BASE');const token=await auth.currentUser.getIdToken();const r=await fetch(base+'/api/shop',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...fields})});const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d;}
export default function App(){
 const [user,U]=useState(null),[profile,P]=useState(null),[email,E]=useState(''),[password,W]=useState(''),[role,R]=useState('customer'),[products,D]=useState([]),[orders,O]=useState([]),[cart,C]=useState({}),[tab,T]=useState('Shop'),[address,A]=useState(''),[search,S]=useState(''),[service,V]=useState('');
 const [location,L]=useState(null),[map,M]=useState(false),[phone,F]=useState(''),[notes,N]=useState([]),[services,Q]=useState([]),[busy,B]=useState(false);
 const [checkout,setCheckout]=useState(null);
 const [serviceAddress,setServiceAddress]=useState('');
 const [theme,setTheme]=useState(null);
 const systemTheme=useColorScheme();
 const dark=(theme??systemTheme)==='dark';
 const colors=dark?darkColors:lightColors;
 const st=dark?darkStyles:lightStyles;
 useEffect(()=>{
   let active=true;
   AsyncStorage.getItem(themeKey).then(value=>{
     if(active&&(value==='dark'||value==='light'))setTheme(current=>current??value);
   }).catch(()=>{});
   return()=>{active=false;};
 },[]);
 const setDark=enabled=>{
   const next=enabled?'dark':'light';
   setTheme(next);
   AsyncStorage.setItem(themeKey,next).catch(()=>{});
 };
 const selectLocation=pin=>{
   A(current=>!current.trim()||(location&&current===pinAddress(location))?pinAddress(pin):current);
   L(pin);
 };
 const deliveryAddress=address.trim()||(location?pinAddress(location):'');
 useEffect(()=>{configurePushDisplay().catch(error=>console.warn('Could not configure push display',error));},[]);
 useEffect(()=>onAuthStateChanged(auth,u=>{U(u);P(null);C({});O([]);N([]);Q([]);setCheckout(null);L(null);A('');setServiceAddress('');F('');T('Shop');}),[]);
 useEffect(()=>{if(!user)return;const a=onSnapshot(doc(db,'users',user.uid),s=>P(s.data()),err=>Alert.alert(err.message));const b=onSnapshot(collection(db,'products'),s=>D(s.docs.map(d=>({id:d.id,...d.data()}))),err=>Alert.alert(err.message));const c=onSnapshot(query(collection(db,'orders'),where('uid','==',user.uid)),s=>O(s.docs.map(d=>({id:d.id,...d.data()}))),err=>Alert.alert(err.message));const n=onSnapshot(query(collection(db,'notifications'),where('uid','==',user.uid)),s=>N(s.docs.map(d=>({id:d.id,...d.data()}))),err=>Alert.alert(err.message));const q=onSnapshot(query(collection(db,'services'),where('uid','==',user.uid)),s=>Q(s.docs.map(d=>({id:d.id,...d.data()}))),err=>Alert.alert(err.message));return()=>{a();b();c();n();q();};},[user]);
 useEffect(()=>{
   if(!checkout||!orders.some(order=>order.id===checkout.id&&order.paymentStatus==='paid'))return;
   setCheckout(null);
   C({});
   T('Orders');
 },[checkout,orders]);
 const openCheckout=async()=>{
   if(!items.length||!deliveryAddress)throw Error('Add a product and enter an address or select a map pin');
   const session=await api('checkout',{
     items:items.map(({productId,qty})=>({productId,qty})),
     address:deliveryAddress,
     location,
   });
   setCheckout({id:session.id,url:base+'/checkout.html#'+new URLSearchParams(session).toString()});
 };
 const closeCheckout=()=>{
   setCheckout(null);
   T('Orders');
 };
 const run=async fn=>{if(busy)return;B(true);try{await fn()}catch(e){Alert.alert('Error',e.message)}finally{B(false)}};
 const price=p=>profile?.role==='dealer'&&profile.approved?p.wholesale:p.price;
 const items=products.filter(p=>cart[p.id]>0).map(p=>({productId:p.id,name:p.name,qty:cart[p.id],price:price(p)}));const total=items.reduce((s,p)=>s+p.qty*p.price,0);
 const btn=(label,fn)=> <TouchableOpacity style={[st.btn,busy&&{opacity:0.6}]} disabled={busy} onPress={fn}><Text style={st.bt}>{label}</Text></TouchableOpacity>;
 const field=(value,set,placeholder,secure=false)=><TextInput style={st.input} value={value} onChangeText={set} placeholder={placeholder} placeholderTextColor={colors.muted} secureTextEntry={secure} autoCapitalize="none"/>;
 if(!user)return <SafeAreaView style={st.root}><StatusBar barStyle={dark?'light-content':'dark-content'}/><View style={st.pad}><Text style={st.title}>AquaMarket</Text><Text style={st.sub}>Clean water. Delivered.</Text>{field(email,E,'Email')}{field(password,W,'Password',true)}{btn('Sign in',()=>run(()=>signInWithEmailAndPassword(auth,email,password)))}{btn('Account type: '+role,()=>R(role==='customer'?'dealer':'customer'))}{btn('Create account',()=>run(async()=>{const x=await createUserWithEmailAndPassword(auth,email,password);await setDoc(doc(db,'users',x.user.uid),{email,role,approved:role==='customer'});} ))}</View></SafeAreaView>;
 return <SafeAreaView style={st.root}><StatusBar barStyle={dark?'light-content':'dark-content'}/><View style={st.pad}><Text style={st.title}>AquaMarket</Text><Text style={st.sub}>{profile?.role==='dealer'?'Dealer • '+(profile.approved?'Approved':'Pending approval'):'Your water essentials'}</Text><View style={{flexDirection:'row',justifyContent:'space-between'}}>{['Shop','Cart','Orders','Service','Profile'].map(x=><TouchableOpacity key={x} onPress={()=>T(x)}><Text style={{color:tab===x?colors.accent:colors.muted,fontWeight:'bold',paddingVertical:12}}>{x}</Text></TouchableOpacity>)}</View></View><ScrollView contentContainerStyle={st.pad}>
 {tab==='Shop'&&<>{field(search,S,'Search products')}{products.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())).map(p=><View key={p.id} style={st.card}><ProductPhoto product={p} dark={dark}/><Text style={st.name}>{p.name}</Text><Text style={st.text}>₹{price(p)}</Text>{btn('Add to cart',()=>C({...cart,[p.id]:(cart[p.id]||0)+1}))}</View>)}</>}
 {tab==='Cart'&&<>{items.map(p=><View key={p.productId} style={st.card}><Text style={st.name}>{p.name}</Text><Text style={st.text}>₹{p.price} × {p.qty}</Text>{btn('Remove one',()=>C({...cart,[p.productId]:p.qty-1}))}</View>)}<Text style={st.name}>Total ₹{total}</Text>{field(address,A,'Delivery address')}{btn(location?'Change map pin':'Pick delivery location on map',()=>M(true))}{location&&<Text style={st.text}>{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</Text>}{btn('Pay with Razorpay (test)',()=>run(openCheckout))}{btn('Place demo order (unpaid)',()=>run(async()=>{if(!items.length||!deliveryAddress||!profile?.approved)throw Error('Add a product, enter an address or select a pin, and use an approved account');const ref=await addDoc(collection(db,'orders'),{uid:user.uid,email:user.email,items,total,address:deliveryAddress,location,status:'placed',paymentStatus:'unpaid',createdAt:serverTimestamp()});C({});T('Orders');Alert.alert('Order placed',ref.id);} ))}</>}
 {tab==='Orders'&&[...orders].sort((a,b)=>(b.createdAt?.seconds??0)-(a.createdAt?.seconds??0)).map(o=><View key={o.id} style={st.card}><Text style={st.name}>{o.status} • ₹{o.total}</Text><Text style={st.text}>{o.id}</Text><Text style={st.text}>{o.paymentStatus}</Text>{o.address&&<Text style={st.sub}>{o.address}</Text>}</View>)}
 {tab==='Service'&&<>{field(service,V,'Describe the service required')}{field(serviceAddress,setServiceAddress,'Service address')}{btn('Book service',()=>run(async()=>{if(!service.trim()||!serviceAddress.trim())throw Error('Enter details and address');await api('service',{description:service,address:serviceAddress});V('');Alert.alert('Service booked');}))}{services.map(q=><View key={q.id} style={st.card}><Text style={st.text}>{q.description} • {q.status}</Text></View>)}</>}
 {tab==='Profile'&&<><View style={st.setting}><Text style={st.name}>Dark mode</Text><Switch accessibilityLabel="Dark mode" value={dark} onValueChange={setDark}/></View><Text style={st.text}>{user.email}</Text><Text style={st.text}>{profile?.role}</Text>{field(phone,F,'Phone +91... (optional)')}{btn('Save phone for SMS',()=>run(async()=>{if(!/^\+\d{8,15}$/.test(phone))throw Error('Use international phone format');await updateDoc(doc(db,'users',user.uid),{phone});}))}{btn('Enable remote notifications',()=>run(async()=>{const fcmToken=await getPushToken();await updateDoc(doc(db,'users',user.uid),{fcmToken});Alert.alert('Push registered');}))}<Text style={st.name}>Notifications</Text>{notes.slice().sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).map(n=><View key={n.id} style={st.card}><Text style={st.name}>{n.title}</Text><Text style={st.text}>{n.body}</Text></View>)}{btn('Sign out',()=>signOut(auth))}</>}
 </ScrollView>
 {checkout&&<Modal visible onRequestClose={closeCheckout} animationType="slide">
   <SafeAreaView style={st.root}>
     <View style={st.checkoutHeader}>
       <TouchableOpacity accessibilityRole="button" onPress={closeCheckout}>
         <Text style={[st.text,{color:colors.accent}]}>Back to orders</Text>
       </TouchableOpacity>
       <TouchableOpacity accessibilityRole="button" onPress={()=>run(()=>Linking.openURL(checkout.url))}>
         <Text style={[st.text,{color:colors.accent}]}>Open in browser</Text>
       </TouchableOpacity>
     </View>
     <WebView source={{uri:checkout.url}} originWhitelist={['*']}
       onShouldStartLoadWithRequest={({url})=>url==='about:blank'||url.startsWith('https://')}
       setSupportMultipleWindows={false} allowFileAccess={false}/>
   </SafeAreaView>
 </Modal>}
 <MapPicker visible={map} onClose={()=>M(false)} onSelect={selectLocation} base={base} dark={dark}/></SafeAreaView>;
}
const lightColors={background:'#eff7f8',surface:'#ffffff',border:'#dbe5e7',text:'#123b49',muted:'#546776',title:'#084c61',accent:'#007e87'};
const darkColors={background:'#101c23',surface:'#1b303a',border:'#37515e',text:'#e9f5f7',muted:'#a9c2cb',title:'#d2f4f8',accent:'#74dde5'};

function createStyles(colors){
 return StyleSheet.create({
   root:{flex:1,paddingTop:Platform.OS==='android'?StatusBar.currentHeight:0,backgroundColor:colors.background},
   pad:{padding:20},
   title:{fontSize:34,fontWeight:'800',color:colors.title},
   sub:{color:colors.muted,marginBottom:12},
   text:{color:colors.text},
   input:{backgroundColor:colors.surface,color:colors.text,borderRadius:10,padding:14,marginVertical:8,borderWidth:1,borderColor:colors.border},
   btn:{backgroundColor:'#007e87',padding:13,borderRadius:10,marginTop:8,alignItems:'center'},
   bt:{color:'white',fontWeight:'700'},
   card:{backgroundColor:colors.surface,padding:15,borderRadius:14,marginBottom:12},
   name:{fontSize:17,fontWeight:'700',color:colors.text},
   checkoutHeader:{flexDirection:'row',justifyContent:'space-between',padding:16},
   setting:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12},
 });
}
const lightStyles=createStyles(lightColors);
const darkStyles=createStyles(darkColors);
