import mysql, {type RowDataPacket, type ResultSetHeader} from 'mysql2/promise';
let pool: ReturnType<typeof mysql.createPool>;
function connection(){if(!pool){for(const key of ['DB_HOST','DB_USER','DB_PASSWORD','DB_NAME'])if(!process.env[key])throw new Error(`Falta configurar ${key}`);pool=mysql.createPool({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME,connectionLimit:5,charset:'utf8mb4',...(process.env.DB_SSL==='true'?{ssl:{rejectUnauthorized:true}}:{})});}return pool;}
class Statement{
 constructor(private sql:string,private values:any[]=[]){ }
 bind(...values:any[]){return new Statement(this.sql,values)}
 async first<T=any>():Promise<T|null>{const [rows]=await connection().execute<RowDataPacket[]>(this.sql,this.values);return (rows[0] as T)||null}
 async all<T=any>():Promise<T[]>{const [rows]=await connection().execute<RowDataPacket[]>(this.sql,this.values);return rows as T[]}
 async run(){const [result]=await connection().execute<ResultSetHeader>(this.sql,this.values);return {meta:{changes:result.affectedRows}}}
}
export const env={DB:{prepare:(sql:string)=>new Statement(sql)}};
